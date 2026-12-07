import { requireSuperAdmin } from '@/lib/admin-access';

export default async function AdministratorsLayout({ children }: { children: React.ReactNode }) {
  await requireSuperAdmin('/admin/administrators');
  return children;
}
