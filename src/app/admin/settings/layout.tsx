import { requireSuperAdmin } from '@/lib/admin-access';

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireSuperAdmin('/admin/settings');
  return children;
}
