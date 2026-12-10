begin;

drop policy if exists islamic_month_content_published_read on public.islamic_month_content;
drop policy if exists islamic_month_content_admin_read on public.islamic_month_content;
drop policy if exists islamic_month_content_admin_insert on public.islamic_month_content;
drop policy if exists islamic_month_content_admin_update on public.islamic_month_content;
drop policy if exists islamic_month_content_admin_delete on public.islamic_month_content;
drop trigger if exists islamic_month_content_guard on public.islamic_month_content;
drop index if exists public.islamic_month_content_published_idx;
drop function if exists public.guard_islamic_month_content();
revoke all on public.islamic_month_content from anon, authenticated;
alter table public.islamic_month_content rename to islamic_month_content_rollback_backup_0024;

update public.profiles
set theme = case when theme in ('light', 'ivory') then 'light' else 'dark' end
where theme not in ('dark', 'light');

alter table public.profiles
  drop constraint if exists profiles_theme_check;
alter table public.profiles
  alter column theme set default 'dark';
alter table public.profiles
  add constraint profiles_theme_check check (theme in ('dark', 'light'));

commit;
