-- MOMIN 0013: profile completion defaults, Salah/template cleanup, and Sunnah completion.
-- This migration is intentionally data-preserving and was not executed.

-- Remove obligatory Salah entries from every general habit template.
-- The five prayer habits are maintained separately and do not belong to template JSON.
update public.habit_templates
set habits = coalesce((
  select jsonb_agg(item)
  from jsonb_array_elements(coalesce(habits, '[]'::jsonb)) item
  where coalesce(item->>'prayer_key', '') = ''
    and lower(coalesce(item->>'name', '')) not in (
      'prayer', 'morning prayer', 'fajr', 'dhuhr', 'zuhr', 'asr', 'maghrib', 'isha',
      'pray fajr', 'pray dhuhr', 'pray asr', 'pray maghrib', 'pray isha'
    )
    and lower(coalesce(item->>'name', '')) !~ '^(pray|prayer|.*salah)'
), '[]'::jsonb),
published = true
where key <> 'five-daily-salah';

-- Keep the explicit Five Daily Salah template outside general template lists.
update public.habit_templates
set published = true
where key = 'five-daily-salah';

create or replace function public.ensure_default_salah_habits(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_category_id uuid;
  v_today date;
  v_timezone text;
begin
  select timezone into v_timezone from public.profiles where id = p_user_id;
  if v_timezone is null then v_timezone := 'UTC'; end if;

  select (timezone(v_timezone, now()))::date into v_today;

  insert into public.categories (user_id, name)
  values (p_user_id, 'Deen')
  on conflict (user_id, lower(name)) do nothing;

  select id into v_category_id
  from public.categories
  where user_id = p_user_id and lower(name) = 'deen';

  insert into public.habits (
    user_id, category_id, name, description, icon, prayer_key, habit_type, status
  )
  values
    (p_user_id, v_category_id, 'Fajr', 'Perform the obligatory Fajr prayer within its prescribed time.', 'moon', 'Fajr', 'checkbox', 'active'),
    (p_user_id, v_category_id, 'Dhuhr', 'Perform the obligatory Dhuhr prayer within its prescribed time.', 'moon', 'Dhuhr', 'checkbox', 'active'),
    (p_user_id, v_category_id, 'Asr', 'Perform the obligatory Asr prayer within its prescribed time.', 'moon', 'Asr', 'checkbox', 'active'),
    (p_user_id, v_category_id, 'Maghrib', 'Perform the obligatory Maghrib prayer within its prescribed time.', 'moon', 'Maghrib', 'checkbox', 'active'),
    (p_user_id, v_category_id, 'Isha', 'Perform the obligatory Isha prayer within its prescribed time.', 'moon', 'Isha', 'checkbox', 'active')
  on conflict (user_id, prayer_key) where prayer_key is not null do nothing;

  insert into public.habit_schedules (
    habit_id, user_id, effective_from, recurrence_type, start_date, active
  )
  select h.id, h.user_id, v_today, 'daily', v_today, true
  from public.habits h
  where h.user_id = p_user_id
    and h.prayer_key is not null
    and not exists (
      select 1 from public.habit_schedules s where s.habit_id = h.id
    )
  on conflict (habit_id, effective_from) do nothing;
end $$;

revoke all on function public.ensure_default_salah_habits(uuid) from public, anon;
grant execute on function public.ensure_default_salah_habits(uuid) to authenticated;

-- Re-run for every existing profile. It is duplicate-safe and preserves completions.
do $$
declare p record;
begin
  for p in select id from public.profiles loop
    perform public.ensure_default_salah_habits(p.id);
  end loop;
end $$;

-- Run defaults whenever profile repair creates or restores a profile.
create or replace function public.ensure_profile()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare u auth.users%rowtype;
begin
  select * into u from auth.users where id = auth.uid();
  if u.id is null then return; end if;
  insert into public.profiles (id, email, display_name)
  values (
    u.id,
    u.email,
    left(coalesce(u.raw_user_meta_data ->> 'display_name', ''), 60)
  )
  on conflict (id) do nothing;
  perform public.ensure_default_salah_habits(u.id);
end $$;

revoke all on function public.ensure_profile() from public, anon;
grant execute on function public.ensure_profile() to authenticated;

-- Ensure profile creation and auth profile trigger add the five Salah habits.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, terms_accepted_at)
  values (
    new.id,
    new.email,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 60),
    case when (new.raw_user_meta_data ->> 'terms_accepted') = 'true' then now() end
  )
  on conflict (id) do update
  set email = excluded.email;
  perform public.ensure_default_salah_habits(new.id);
  return new;
end $$;

-- Daily Sunnah completion history; no duplicate rows per user/practice/day.
create table if not exists public.user_sunnah_completions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  sunnah_id uuid not null references public.sunnah_entries(id) on delete cascade,
  local_date date not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, sunnah_id, local_date)
);

alter table public.user_sunnah_completions enable row level security;

drop policy if exists user_sunnah_completions_all on public.user_sunnah_completions;
create policy user_sunnah_completions_all
on public.user_sunnah_completions
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create index if not exists user_sunnah_completions_recent_idx
  on public.user_sunnah_completions(user_id, local_date desc, sunnah_id);
