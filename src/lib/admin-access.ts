import 'server-only';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function requireSuperAdmin(next: string) {
  const sb = await createClient();
  const { data: { user }, error: authError } = await sb.auth.getUser();
  if (authError?.name === 'AuthSessionMissingError') redirect(`/login?next=${encodeURIComponent(next)}`);
  if (authError) throw new Error(`Could not validate admin session: ${authError.message}`);
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== 'aal2') redirect('/settings/privacy');
  const { data: allowed, error } = await sb.rpc('has_admin_permission', { p_permission: 'admins.manage' });
  if (error) throw new Error(`Could not validate Super Admin access: ${error.message}`);
  if (allowed !== true) redirect('/admin');
}
