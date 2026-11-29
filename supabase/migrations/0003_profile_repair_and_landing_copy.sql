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
