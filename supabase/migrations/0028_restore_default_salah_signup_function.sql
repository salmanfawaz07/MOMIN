begin;

create or replace function public.ensure_default_salah_habits(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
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

commit;
