import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin-shell';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

type AdminRole = 'super_admin' | 'content_admin' | 'community_moderator' | 'support_admin' | 'read_only_admin' | 'reviewer';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const sb = await createClient();
  const { data: { user }, error: authError } = await sb.auth.getUser();
  if (authError?.name === 'AuthSessionMissingError') redirect('/login?next=%2Fadmin');
  if (authError) throw new Error(`Could not validate admin session: ${authError.message}`);
  if (!user) redirect('/login?next=%2Fadmin');

  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== 'aal2') redirect('/settings/privacy');

  const { data: loadedMembership, error } = await sb
    .from('admin_memberships')
    .select('role,is_active')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw new Error(`Could not validate admin permissions: ${error.message}`);
  let membership = loadedMembership;
  if (!membership) {
    const { data: profile, error: profileError } = await sb.from('profiles')
      .select('role').eq('id', user.id).maybeSingle();
    if (profileError) throw new Error(`Could not check legacy admin access: ${profileError.message}`);
    if (profile?.role === 'admin') {
      const service = createAdminClient();
      const { error: repairError } = await service.from('admin_memberships').upsert({
        user_id: user.id,
        role: 'super_admin',
        is_active: true,
      }, { onConflict: 'user_id', ignoreDuplicates: true });
      if (repairError) throw new Error(`Could not restore legacy admin access: ${repairError.message}`);
      const { data: repairedMembership, error: reloadError } = await sb.from('admin_memberships')
        .select('role,is_active').eq('user_id', user.id).maybeSingle();
      if (reloadError) throw new Error(`Could not reload admin permissions: ${reloadError.message}`);
      membership = repairedMembership;
    }
  }
  if (!membership?.is_active) redirect('/home');

  const role = membership.role as AdminRole;
  if (!['super_admin', 'content_admin', 'community_moderator', 'support_admin', 'read_only_admin', 'reviewer'].includes(role)) {
    throw new Error('Admin account has an unsupported role.');
  }

  return <AdminShell email={user.email ?? ''} role={role}>{children}</AdminShell>;
}
