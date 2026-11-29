-- MOMIN schema. Run in the Supabase SQL editor or via `supabase db push`.
create extension if not exists pgcrypto;

-- Shared helpers -------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- profiles -------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  email text,
  avatar_url text,
  timezone text not null default 'UTC',
  week_start smallint not null default 1 check (week_start in (0, 1, 6)),
  date_format text not null default 'DMY' check (date_format in ('DMY', 'MDY', 'YMD')),
  time_format text not null default '24h' check (time_format in ('24h', '12h')),
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  role text not null default 'user' check (role in ('user', 'admin')),
  onboarded boolean not null default false,
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

create or replace function public.validate_timezone() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from pg_timezone_names where name = new.timezone) then
    raise exception 'Invalid timezone: %', new.timezone;
  end if;
  return new;
end $$;
create trigger profiles_tz before insert or update of timezone on public.profiles for each row execute function public.validate_timezone();

-- Every new auth user gets a profile with the standard 'user' role. Metadata can never set the role.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name, terms_accepted_at)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 60),
          case when (new.raw_user_meta_data ->> 'terms_accepted') = 'true' then now() end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- categories -----------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  icon text,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index categories_user_name_uq on public.categories (user_id, lower(name));

-- habits ---------------------------------------------------------------------
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  icon text,
  habit_type text not null default 'checkbox' check (habit_type in ('checkbox', 'numeric', 'duration')),
  target_value numeric check (target_value is null or target_value > 0),   -- numeric: units, duration: minutes
  unit text check (unit is null or char_length(unit) <= 20),
  increment numeric not null default 1 check (increment > 0),
  threshold smallint not null default 100 check (threshold between 1 and 100),
  status text not null default 'active' check (status in ('active', 'paused', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  check (habit_type = 'checkbox' or target_value is not null)
);
create index habits_user_idx on public.habits (user_id, status);
create trigger habits_updated before update on public.habits for each row execute function public.set_updated_at();

-- habit_schedules (versioned: each row applies from effective_from onwards) -----
create table public.habit_schedules (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null,
  user_id uuid not null,
  effective_from date not null,
  recurrence_type text not null check (recurrence_type in ('daily', 'weekdays', 'weekly_target', 'custom')),
  selected_days smallint[] not null default '{}' check (selected_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  weekly_target smallint check (weekly_target is null or weekly_target between 1 and 7),
  interval_days smallint check (interval_days is null or interval_days between 2 and 365),
  start_date date not null,
  end_date date,
  reminder_time time,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (habit_id, effective_from),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade,
  check (end_date is null or end_date >= start_date),
  check (recurrence_type <> 'weekdays' or cardinality(selected_days) > 0),
  check (recurrence_type <> 'weekly_target' or weekly_target is not null),
  check (recurrence_type <> 'custom' or interval_days is not null)
);
create index habit_schedules_user_idx on public.habit_schedules (user_id, habit_id);

-- habit_completions ----------------------------------------------------------
create table public.habit_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  habit_id uuid not null,
  local_date date not null,                -- calendar day in the user's timezone
  status text not null check (status in ('completed', 'partial')),
  numeric_value numeric check (numeric_value is null or numeric_value >= 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds between 0 and 86400),
  target_snapshot numeric,                 -- target in force when recorded (history stays accurate)
  completed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, habit_id, local_date),  -- no duplicate records per occurrence
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);
create index habit_completions_user_date_idx on public.habit_completions (user_id, local_date);
create trigger completions_updated before update on public.habit_completions for each row execute function public.set_updated_at();

-- notification_preferences ----------------------------------------------------
create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  enabled boolean not null default false,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create trigger notif_updated before update on public.notification_preferences for each row execute function public.set_updated_at();

-- Editable site content (empty by default; edited by admins only) -------------
create table public.landing_slides (
  position smallint primary key check (position between 1 and 4),
  label text not null default '',
  heading text not null default '',
  description text not null default '',
  background_image_url text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.landing_slides (position) values (1), (2), (3), (4);
create trigger slides_updated before update on public.landing_slides for each row execute function public.set_updated_at();

create table public.site_content (
  key text primary key check (key in ('terms', 'privacy')),
  title text not null default '',
  body text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.site_content (key) values ('terms'), ('privacy');
create trigger content_updated before update on public.site_content for each row execute function public.set_updated_at();
