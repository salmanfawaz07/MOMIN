import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export default async function SiteContentAdminLayout({ children }: { children: React.ReactNode }) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/login?next=%2Fadmin%2Fcontent');
  const { data: membership, error } = await sb
    .from('admin_memberships')
    .select('role,is_active')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw new Error(`Could not check site-content permission: ${error.message}`);
  if (!membership?.is_active || membership.role !== 'super_admin') redirect('/admin');
  return children;
}
