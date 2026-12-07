import { requireSuperAdmin } from '@/lib/admin-access';

export default async function ActivityLayout({ children }: { children: React.ReactNode }) {
  await requireSuperAdmin('/admin/activity');
  return children;
}
