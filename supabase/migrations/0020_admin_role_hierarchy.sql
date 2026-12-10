begin;

alter table public.admin_memberships
  drop constraint if exists admin_memberships_role_check;

alter table public.admin_memberships
  add constraint admin_memberships_role_check
  check (role in (
    'super_admin',
    'content_admin',
    'community_moderator',
    'support_admin',
    'read_only_admin',
    'reviewer'
  ));

create or replace function public.has_admin_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.admin_memberships m
    where m.user_id = (select auth.uid())
      and m.is_active
      and case p_permission
        when 'content.edit' then m.role in ('super_admin', 'content_admin')
        when 'content.review' then m.role in ('super_admin', 'content_admin', 'reviewer', 'community_moderator')
        when 'content.publish' then m.role in ('super_admin', 'content_admin')
        when 'community.moderate' then m.role in ('super_admin', 'community_moderator')
        when 'support.view' then m.role in ('super_admin', 'support_admin', 'read_only_admin')
        when 'audit.read' then m.role in ('super_admin', 'support_admin', 'read_only_admin')
        when 'admins.manage' then m.role = 'super_admin'
        when 'system.manage' then m.role = 'super_admin'
        else false
      end
  )
$$;

revoke all on function public.has_admin_permission(text) from public, anon;
grant execute on function public.has_admin_permission(text) to authenticated;

insert into public.site_content (key, title, body)
values
  ('privacy', 'Privacy Policy', 'MOMIN Privacy Notice is maintained in the application privacy page. The operator must complete its identity, contact details and verified retention/subprocessor details before public launch.'),
  ('terms', 'Terms of Service', 'MOMIN Terms of Service are maintained in the application terms page. The operator must complete its identity, grievance contact and effective date before public launch.')
on conflict (key) do nothing;

commit;
