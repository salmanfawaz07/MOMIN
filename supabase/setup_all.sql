-- MOMIN one-paste setup: reset + schema + RLS + profile repair + landing text.
-- WARNING: starts by wiping the public schema (see 0000). Paste all of this into the Supabase SQL editor and Run once.

-- DESTRUCTIVE: wipes everything in the `public` schema (tables, types, functions) so MOMIN's schema can be
-- installed cleanly. Use only on a project that holds no data you need. Auth users are NOT deleted.
drop trigger if exists on_auth_user_created on auth.users;
drop policy if exists avatars_read on storage.objects;
drop policy if exists avatars_insert on storage.objects;
drop policy if exists avatars_update on storage.objects;
drop policy if exists avatars_delete on storage.objects;
drop schema if exists public cascade;
create schema public;
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all on schema public to postgres, service_role;
alter default privileges in schema public grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to postgres, anon, authenticated, service_role;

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
  theme text not null default 'dark' check (theme in ('dark', 'light', 'emerald', 'burgundy', 'ivory', 'earth', 'midnight', 'amethyst', 'rose-pink')),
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
  description text not null default '',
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
insert into public.site_content (key, title, body) values
  ('terms', 'Terms of Service', $terms$
Effective Date: 10 December 2026

By using MOMIN, you agree to the following:

1. MOMIN is open to everyone. Users below 18 must have valid parental or legal guardian consent. Users aged 18 and above can join independently.
2. Use MOMIN responsibly and lawfully.
3. Do not misuse, damage, hack or disrupt the platform.
4. You are responsible for your account and its activities.
5. Do not post harmful, abusive, misleading or unlawful content or violate anyone's rights.
6. MOMIN provides Islamic educational content, including Dua, Dhikr and Sunnah, for informational purposes and does not issue Fatwas or guarantee personal, academic, health or religious outcomes.
7. Community posts may be visible to other users, while messages are intended for conversation participants.
8. We may suspend accounts that violate these Terms.
9. We may update or discontinue features when necessary.
10. Continued use means acceptance of updated Terms, where permitted by law.

Operator: Mohammed Salman Fawaz
Privacy and grievance contact: mohammedsalmanfawaz@gmail.com

An approved adult identity and guardian-relationship verification method is not yet integrated. Until it is, under-18 consent requests remain pending and accounts are not activated. Email access alone does not prove adult identity or the parent/guardian relationship.
$terms$),
  ('privacy', 'Privacy Policy', $privacy$
Effective Date: 10 December 2026

Your privacy matters to us.

1. **Information:** We collect account details, profile information, habits, schedules, activity and progress records.
2. **Purpose:** We use this information to operate, maintain, personalise and improve MOMIN.
3. **Privacy:** Personal habits and progress are private by default. Community posts may be public, and messages are accessible to their intended participants.
4. **Sharing:** We do not sell your personal information. Data may be processed by trusted service providers to operate MOMIN.
5. **Security:** We use appropriate security measures to protect your personal information.
6. **Third Parties:** MOMIN uses services such as Supabase and Vercel to provide its features.
7. **Parental Consent:** Users below 18 require valid parental or legal guardian consent, and related information may be processed to manage that consent.
8. **Your Rights:** You may request access, correction or deletion of your personal information, subject to applicable laws.
9. **Updates:** This Privacy Policy may be updated as MOMIN evolves.

Responsible person: Mohammed Salman Fawaz
Privacy and grievance contact: mohammedsalmanfawaz@gmail.com

No adult identity or guardian-relationship verification provider is currently integrated. Email ownership verification does not prove adult identity or the parent/guardian relationship, and under-18 consent requests remain pending.
$privacy$);
create trigger content_updated before update on public.site_content for each row execute function public.set_updated_at();

-- Row Level Security. Every table is locked down; users only ever touch their own rows.
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.habits enable row level security;
alter table public.habit_schedules enable row level security;
alter table public.habit_completions enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.landing_slides enable row level security;
alter table public.site_content enable row level security;

-- profiles: read/update own row. No client insert (trigger creates it) and no client delete.
create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Column-level privileges: `role`, `email`, `id` can never be changed by a client (no privilege escalation).
revoke update on public.profiles from authenticated, anon;
grant update (display_name, avatar_url, timezone, week_start, date_format, time_format, theme, onboarded, terms_accepted_at) on public.profiles to authenticated;

-- Owned tables
create policy categories_all on public.categories for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy habits_all on public.habits for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy schedules_all on public.habit_schedules for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy completions_all on public.habit_completions for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notif_all on public.notification_preferences for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Public content: anyone can read; only admins can write.
create policy slides_read on public.landing_slides for select to anon, authenticated using (true);
create policy slides_write on public.landing_slides for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy content_read on public.site_content for select to anon, authenticated using (true);
create policy content_write on public.site_content for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Avatars: public read, writes only inside the user's own folder `<uid>/...`, 2 MB images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set file_size_limit = 2097152, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
create policy avatars_read on storage.objects for select using (bucket_id = 'avatars');
create policy avatars_insert on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_update on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_delete on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- To make yourself an administrator (never possible through public sign-up), run once in the SQL editor:
--   update public.profiles set role = 'admin' where email = 'you@example.com';

-- 1) Repair: accounts created before the schema/trigger existed have no profile row, which made the app
--    send signed-in users back to the login page. Backfill them and let the app self-heal in future.
insert into public.profiles (id, email, display_name)
select id, email, left(coalesce(raw_user_meta_data ->> 'display_name', ''), 60) from auth.users
on conflict (id) do nothing;

create or replace function public.ensure_profile() returns void language plpgsql security definer set search_path = public as $$
declare u auth.users%rowtype;
begin
  select * into u from auth.users where id = auth.uid();
  if u.id is null then return; end if;
  insert into public.profiles (id, email, display_name)
  values (u.id, u.email, left(coalesce(u.raw_user_meta_data ->> 'display_name', ''), 60))
  on conflict (id) do nothing;
end $$;
revoke all on function public.ensure_profile() from public, anon;
grant execute on function public.ensure_profile() to authenticated;

-- 2) Starting landing-page text. Only fills slides that are still empty; edit anytime at /admin/content.
update public.landing_slides set label = 'Daily routine', heading = 'Your day, organised.',
  description = 'See everything scheduled for today in one place and tick it off as you go.' where position = 1 and heading = '';
update public.landing_slides set label = 'Habit management', heading = 'Habits that fit your life.',
  description = 'Create checkbox, numeric or timed habits, choose the days they repeat, and change them whenever your routine changes.' where position = 2 and heading = '';
update public.landing_slides set label = 'Progress tracking', heading = 'See what is working.',
  description = 'Completion rates, streaks and charts, calculated only from the days a habit was actually scheduled.' where position = 3 and heading = '';
update public.landing_slides set label = 'Personal history', heading = 'Every day on record.',
  description = 'Open any date in the calendar to review what you did, and correct past records when you need to.' where position = 4 and heading = '';
