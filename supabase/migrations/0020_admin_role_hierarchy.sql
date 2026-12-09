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
  ('privacy', 'Privacy Policy', 'Effective Date: 10 December 2026

Your privacy matters to us.

1. Information: We collect account details, profile information, habits, schedules, activity and progress records.
2. Purpose: We use this information to operate, maintain, personalise and improve MOMIN.
3. Privacy: Personal habits and progress are private by default. Community posts may be public, and messages are accessible to their intended participants.
4. Sharing: We do not sell your personal information. Data may be processed by trusted service providers to operate MOMIN.
5. Security: We use appropriate security measures to protect your personal information.
6. Third Parties: MOMIN uses services such as Supabase and Vercel to provide its features.
7. Parental Consent: Users below 18 require valid parental or legal guardian consent, and related information may be processed to manage that consent.
8. Your Rights: You may request access, correction or deletion of your personal information, subject to applicable laws.
9. Updates: This Privacy Policy may be updated as MOMIN evolves.

Responsible person: Mohammed Salman Fawaz
Privacy and grievance contact: mohammedsalmanfawaz@gmail.com

No adult identity or guardian-relationship verification provider is currently integrated. Email ownership verification does not prove adult identity or the parent/guardian relationship, and under-18 consent requests remain pending.'),
  ('terms', 'Terms of Service', 'Effective Date: 10 December 2026

By using MOMIN, you agree to the following:

1. MOMIN is open to everyone. Users below 18 must have valid parental or legal guardian consent. Users aged 18 and above can join independently.
2. Use MOMIN responsibly and lawfully.
3. Do not misuse, damage, hack or disrupt the platform.
4. You are responsible for your account and its activities.
5. Do not post harmful, abusive, misleading or unlawful content or violate anyone''s rights.
6. MOMIN provides Islamic educational content, including Dua, Dhikr and Sunnah, for informational purposes and does not issue Fatwas or guarantee personal, academic, health or religious outcomes.
7. Community posts may be visible to other users, while messages are intended for conversation participants.
8. We may suspend accounts that violate these Terms.
9. We may update or discontinue features when necessary.
10. Continued use means acceptance of updated Terms, where permitted by law.

Operator: Mohammed Salman Fawaz
Privacy and grievance contact: mohammedsalmanfawaz@gmail.com

An approved adult identity and guardian-relationship verification method is not yet integrated. Until it is, under-18 consent requests remain pending and accounts are not activated. Email access alone does not prove adult identity or the parent/guardian relationship.')
on conflict (key) do nothing;

commit;
