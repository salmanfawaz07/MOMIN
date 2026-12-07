import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin-shell';
import { createClient } from '@/lib/supabase/server';

type AdminRole = 'super_admin' | 'content_admin' | 'reviewer';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const sb = await createClient();
  const { data: { user }, error: authError } = await sb.auth.getUser();
  if (authError) throw new Error(`Could not validate admin session: ${authError.message}`);
  if (!user) redirect('/login?next=%2Fadmin');

  const { data: membership, error } = await sb
    .from('admin_memberships')
    .select('role,is_active')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw new Error(`Could not validate admin permissions: ${error.message}`);
  if (!membership?.is_active) redirect('/home');

  const role = membership.role as AdminRole;
  if (!['super_admin', 'content_admin', 'reviewer'].includes(role)) {
    throw new Error('Admin account has an unsupported role.');
  }

  return <AdminShell email={user.email ?? ''} role={role}>{children}</AdminShell>;
}
