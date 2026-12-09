begin;

alter table public.profiles
  add column if not exists date_of_birth date,
  add column if not exists parental_consent_status text not null default 'not_required'
    check (parental_consent_status in ('not_required', 'granted', 'withdrawn'));

create table if not exists public.parental_consent_requests (
  id uuid primary key default gen_random_uuid(),
  child_user_id uuid unique references public.profiles(id) on delete set null,
  child_date_of_birth date,
  guardian_name text not null check (char_length(btrim(guardian_name)) between 2 and 160),
  guardian_email text not null check (char_length(guardian_email) <= 320),
  relationship text not null check (relationship in ('parent', 'legal_guardian')),
  status text not null default 'pending'
    check (status in ('pending', 'email_verified', 'adult_verification_pending', 'consent_granted', 'consent_rejected', 'consent_expired', 'consent_withdrawn')),
  consent_requested_at timestamptz not null default now(),
  email_verified_at timestamptz,
  adult_verification_status text not null default 'not_started'
    check (adult_verification_status in ('not_started', 'pending', 'verified', 'rejected')),
  adult_verification_method text,
  parent_consent_submitted_at timestamptz,
  consent_granted_at timestamptz,
  consent_withdrawn_at timestamptz,
  terms_accepted boolean not null default false,
  privacy_acknowledged boolean not null default false,
  policy_version text not null default '2026-12-10',
  verification_token_hash text unique,
  token_expires_at timestamptz,
  child_session_hash text unique,
  child_session_expires_at timestamptz,
  parent_session_hash text unique,
  parent_session_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'consent_granted' or consent_granted_at is not null),
  check (status <> 'consent_withdrawn' or consent_withdrawn_at is not null),
  check (status <> 'consent_granted' or (adult_verification_status = 'verified' and terms_accepted and privacy_acknowledged))
);

create index if not exists parental_consent_status_expiry_idx
  on public.parental_consent_requests(status, token_expires_at);
create index if not exists parental_consent_guardian_email_idx
  on public.parental_consent_requests(lower(guardian_email));

create table if not exists public.parental_consent_audit (
  id bigint generated always as identity primary key,
  request_id uuid references public.parental_consent_requests(id) on delete set null,
  event text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.parental_consent_requests enable row level security;
alter table public.parental_consent_audit enable row level security;
revoke all on public.parental_consent_requests, public.parental_consent_audit from public, anon, authenticated;
grant all on public.parental_consent_requests, public.parental_consent_audit to service_role;

create or replace function public.audit_parental_consent_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.parental_consent_audit(request_id, event)
    values (new.id, 'consent_request_created');
  elsif old.status is distinct from new.status then
    insert into public.parental_consent_audit(request_id, event, details)
    values (new.id, 'status_changed', jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  if tg_op = 'UPDATE' and (
    old.child_date_of_birth is distinct from new.child_date_of_birth
    or old.guardian_name is distinct from new.guardian_name
    or old.guardian_email is distinct from new.guardian_email
  ) then
    insert into public.parental_consent_audit(request_id, event)
    values (new.id, 'personal_data_scrubbed');
  end if;
  return new;
end $$;

revoke all on function public.audit_parental_consent_change() from public, anon, authenticated;
drop trigger if exists parental_consent_audit_change on public.parental_consent_requests;
create trigger parental_consent_audit_change
  after insert or update on public.parental_consent_requests
  for each row execute function public.audit_parental_consent_change();

create or replace function public.withdraw_parental_consent(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  child_id uuid;
begin
  update public.parental_consent_requests
    set status = 'consent_withdrawn', consent_withdrawn_at = now(),
      verification_token_hash = null, parent_session_hash = null, parent_session_expires_at = null,
      updated_at = now()
    where id = p_request_id
      and status in ('pending', 'email_verified', 'adult_verification_pending', 'consent_granted')
    returning child_user_id into child_id;
  if not found then return false; end if;

  if child_id is not null then
    update public.profiles set parental_consent_status = 'withdrawn' where id = child_id;
    update public.user_consents set accepted = false, withdrawn_at = now()
      where user_id = child_id and consent_type = 'privacy' and withdrawn_at is null;
  end if;
  return true;
end $$;

revoke all on function public.withdraw_parental_consent(uuid) from public, anon, authenticated;
grant execute on function public.withdraw_parental_consent(uuid) to service_role;

create or replace function public.scrub_deleted_child_consent()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  update public.parental_consent_requests
    set child_user_id = null, child_date_of_birth = null,
      guardian_name = 'Removed', guardian_email = 'removed+' || id::text || '@invalid.example',
      status = 'consent_withdrawn', consent_withdrawn_at = coalesce(consent_withdrawn_at, now()),
      verification_token_hash = null, token_expires_at = null,
      child_session_hash = null, child_session_expires_at = null,
      parent_session_hash = null, parent_session_expires_at = null, updated_at = now()
    where child_user_id = old.id;
  return old;
end $$;

revoke all on function public.scrub_deleted_child_consent() from public, anon, authenticated;
drop trigger if exists scrub_deleted_child_consent on public.profiles;
create trigger scrub_deleted_child_consent
  before delete on public.profiles
  for each row execute function public.scrub_deleted_child_consent();

create or replace function public.account_access_allowed()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select coalesce((
    select p.parental_consent_status not in ('withdrawn')
    from public.profiles p
    where p.id = (select auth.uid())
  ), false)
$$;
revoke all on function public.account_access_allowed() from public, anon;
grant execute on function public.account_access_allowed() to authenticated;

do $$
declare item record;
begin
  for item in
    select n.nspname, c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
  loop
    execute format('drop policy if exists parental_consent_account_guard on %I.%I', item.nspname, item.relname);
    execute format(
      'create policy parental_consent_account_guard on %I.%I as restrictive for all to authenticated using (public.account_access_allowed()) with check (public.account_access_allowed())',
      item.nspname, item.relname
    );
  end loop;
end $$;

drop policy if exists parental_consent_storage_guard on storage.objects;
create policy parental_consent_storage_guard on storage.objects
  as restrictive for all to authenticated
  using (public.account_access_allowed())
  with check (public.account_access_allowed());

create or replace function public.validate_signup_age_and_consent()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  dob date;
  years_old integer;
  request_id uuid;
  request public.parental_consent_requests%rowtype;
begin
  -- Auth invitations are issued only through the server-authorized administrator flow.
  if new.invited_at is not null then
    return new;
  end if;

  begin
    dob := (new.raw_user_meta_data ->> 'date_of_birth')::date;
  exception when others then
    raise exception 'A valid date of birth is required';
  end;
  if dob is null or dob > current_date then
    raise exception 'A valid date of birth is required';
  end if;
  years_old := extract(year from age((now() at time zone 'UTC')::date, dob));

  if years_old >= 18 then
    if (new.raw_user_meta_data ->> 'terms_accepted') is distinct from 'true'
      or (new.raw_user_meta_data ->> 'privacy_acknowledged') is distinct from 'true' then
      raise exception 'Terms and privacy acknowledgement are required';
    end if;
    new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb)
      || jsonb_build_object('parental_consent_status', 'not_required');
    return new;
  end if;

  begin
    request_id := (new.raw_user_meta_data ->> 'parental_consent_request_id')::uuid;
  exception when others then
    raise exception 'Verified guardian consent is required';
  end;
  select * into request
  from public.parental_consent_requests
  where id = request_id
    and child_date_of_birth = dob
    and status = 'consent_granted'
    and adult_verification_status = 'verified'
    and terms_accepted
    and privacy_acknowledged
    and child_user_id is null;
  if not found then
    raise exception 'Verified guardian consent is required';
  end if;
  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb)
    || jsonb_build_object('parental_consent_status', 'granted');
  return new;
end $$;

drop trigger if exists validate_signup_age_and_consent on auth.users;
create trigger validate_signup_age_and_consent
  before insert on auth.users
  for each row execute function public.validate_signup_age_and_consent();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  dob date;
  request_id uuid;
  granted_status text;
begin
  if new.invited_at is not null then
    insert into public.profiles (id, email, display_name, terms_accepted_at)
    values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 60),
      case when (new.raw_user_meta_data ->> 'terms_accepted') = 'true' then now() end)
    on conflict (id) do update set email = excluded.email;
    perform public.ensure_default_salah_habits(new.id);
    return new;
  end if;

  dob := (new.raw_user_meta_data ->> 'date_of_birth')::date;
  granted_status := coalesce(new.raw_user_meta_data ->> 'parental_consent_status', 'not_required');
  insert into public.profiles (id, email, display_name, terms_accepted_at, date_of_birth, parental_consent_status)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 60),
    case when (new.raw_user_meta_data ->> 'terms_accepted') = 'true' then now() end,
    dob, granted_status)
  on conflict (id) do update set email = excluded.email, date_of_birth = excluded.date_of_birth,
    parental_consent_status = excluded.parental_consent_status;
  if (new.raw_user_meta_data ->> 'terms_accepted') = 'true' then
    insert into public.user_consents(user_id, consent_type, policy_version, accepted)
    values (new.id, 'terms', '2026-12-10', true);
  end if;
  if (new.raw_user_meta_data ->> 'privacy_acknowledged') = 'true' then
    insert into public.user_consents(user_id, consent_type, policy_version, accepted)
    values (new.id, 'privacy', '2026-12-10', true);
  end if;
  perform public.ensure_default_salah_habits(new.id);

  if granted_status = 'granted' then
    request_id := (new.raw_user_meta_data ->> 'parental_consent_request_id')::uuid;
    update public.parental_consent_requests
      set child_user_id = new.id, updated_at = now()
      where id = request_id and child_user_id is null and status = 'consent_granted'
        and adult_verification_status = 'verified' and child_date_of_birth = dob;
    if not found then raise exception 'Verified guardian consent could not be linked'; end if;
  end if;
  return new;
end $$;

commit;
