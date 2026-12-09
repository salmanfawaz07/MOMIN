begin;

drop policy if exists community_reports_select on public.community_reports;
create policy community_reports_select on public.community_reports
  for select to authenticated using (
    reporter_id = (select auth.uid())
    or public.has_admin_permission('community.moderate')
  );

alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.prayer_time_cache enable row level security;
alter table public.notification_deliveries enable row level security;
revoke all on public.prayer_time_cache, public.notification_deliveries from anon, authenticated;
grant all on public.prayer_time_cache, public.notification_deliveries to service_role;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.habits enable row level security;
alter table public.habit_schedules enable row level security;
alter table public.habit_completions enable row level security;
alter table public.goals enable row level security;
alter table public.user_achievements enable row level security;
alter table public.prayer_preferences enable row level security;

commit;
