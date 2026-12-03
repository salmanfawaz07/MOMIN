alter table public.habits add column if not exists prayer_key text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'habits_prayer_key_check'
      and conrelid = 'public.habits'::regclass
  ) then
    alter table public.habits
      add constraint habits_prayer_key_check
      check (prayer_key is null or prayer_key in ('Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'));
  end if;
end $$;

create unique index if not exists habits_user_prayer_key_uq
  on public.habits(user_id, prayer_key)
  where prayer_key is not null;

insert into public.habit_templates (key, name, description, habits, published)
values (
  'five-daily-salah',
  'Five Daily Salah',
  'Track the five obligatory daily prayers using your saved prayer location and calculation preferences.',
  '[
    {"name":"Fajr Salah","description":"Perform the obligatory Fajr prayer within its prescribed time.","type":"checkbox","category":"Deen","icon":"moon","recurrence":"daily","prayer_key":"Fajr","reminder_enabled":true},
    {"name":"Zuhr Salah","description":"Perform the obligatory Zuhr prayer within its prescribed time.","type":"checkbox","category":"Deen","icon":"moon","recurrence":"daily","prayer_key":"Dhuhr","reminder_enabled":true},
    {"name":"Asr Salah","description":"Perform the obligatory Asr prayer within its prescribed time.","type":"checkbox","category":"Deen","icon":"moon","recurrence":"daily","prayer_key":"Asr","reminder_enabled":true},
    {"name":"Maghrib Salah","description":"Perform the obligatory Maghrib prayer within its prescribed time.","type":"checkbox","category":"Deen","icon":"moon","recurrence":"daily","prayer_key":"Maghrib","reminder_enabled":true},
    {"name":"Isha Salah","description":"Perform the obligatory Isha prayer within its prescribed time.","type":"checkbox","category":"Deen","icon":"moon","recurrence":"daily","prayer_key":"Isha","reminder_enabled":true}
  ]'::jsonb,
  true
)
on conflict (key) do update
set name = excluded.name,
    description = excluded.description,
    habits = excluded.habits,
    published = true;

insert into public.categories (user_id, name)
select p.id, 'Deen'
from public.profiles p
on conflict do nothing;

insert into public.habits (user_id, category_id, name, description, icon, prayer_key, habit_type, status)
select
  p.id,
  c.id,
  item.habit->>'name',
  item.habit->>'description',
  item.habit->>'icon',
  item.habit->>'prayer_key',
  'checkbox',
  'active'
from public.profiles p
cross join lateral jsonb_array_elements(
  (select habits from public.habit_templates where key = 'five-daily-salah')
) as item(habit)
join public.categories c
  on c.user_id = p.id
  and lower(c.name) = lower(item.habit->>'category')
where item.habit ? 'prayer_key'
  and not exists (
    select 1
    from public.habits existing
    where existing.user_id = p.id
      and existing.prayer_key = item.habit->>'prayer_key'
  )
on conflict do nothing;

insert into public.habit_schedules (habit_id, user_id, effective_from, recurrence_type, start_date, active)
select
  h.id,
  h.user_id,
  (timezone(p.timezone, now()))::date,
  'daily',
  (timezone(p.timezone, now()))::date,
  true
from public.habits h
join public.profiles p on p.id = h.user_id
where h.prayer_key is not null
  and not exists (
    select 1 from public.habit_schedules s where s.habit_id = h.id
  )
on conflict (habit_id, effective_from) do nothing;

create table if not exists public.prayer_time_cache (
  user_id uuid not null references public.profiles(id) on delete cascade,
  local_date date not null,
  latitude numeric not null,
  longitude numeric not null,
  timezone text not null,
  calculation_method text not null,
  asr_method text not null,
  timings jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, local_date)
);
alter table public.prayer_time_cache enable row level security;
revoke all on public.prayer_time_cache from anon, authenticated;
grant all on public.prayer_time_cache to service_role;

create table if not exists public.notification_deliveries (
  user_id uuid not null references public.profiles(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  notification_key text not null,
  created_at timestamptz not null default now(),
  primary key (subscription_id, notification_key)
);
alter table public.notification_deliveries enable row level security;
revoke all on public.notification_deliveries from anon, authenticated;
grant all on public.notification_deliveries to service_role;
