begin;

create table if not exists public.user_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  consent_type text not null check (consent_type in ('terms', 'privacy')),
  policy_version text not null,
  accepted boolean not null,
  accepted_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  check (withdrawn_at is null or accepted = false)
);

alter table public.user_consents enable row level security;

drop policy if exists user_consents_select on public.user_consents;
create policy user_consents_select on public.user_consents
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists user_consents_insert on public.user_consents;
create policy user_consents_insert on public.user_consents
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists user_consents_update on public.user_consents;
create policy user_consents_update on public.user_consents
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.user_consents from anon;
grant select, insert, update on public.user_consents to authenticated;

commit;
