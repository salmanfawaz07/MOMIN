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
