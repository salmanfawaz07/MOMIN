import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';

export default async function AdminSettingsPage() {
  const sb = await createClient();
  const { data: role, error: roleError } = await sb.rpc('current_admin_role');
  if (roleError) throw new Error(`Could not load administrator role: ${roleError.message}`);
  const { count, error } = await sb.from('deen_categories').select('id', { count: 'exact', head: true }).is('deleted_at', null);
  if (error) throw new Error(`Could not check the Deen library: ${error.message}`);

  return (
    <div className="animate-rise space-y-6">
      <header><p className="eyebrow">Platform configuration</p><h1 className="serif mt-1 text-4xl">Settings</h1></header>
      <section className="card space-y-4 p-5">
        <h2 className="serif text-2xl">Editorial system status</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div><dt className="eyebrow">Current role</dt><dd className="mt-1 capitalize">{String(role).replace('_', ' ')}</dd></div>
          <div><dt className="eyebrow">Active Deen categories</dt><dd className="mt-1 tabular-nums">{count ?? 0}</dd></div>
          <div><dt className="eyebrow">Media bucket</dt><dd className="mt-1">Private · deen-media</dd></div>
          <div><dt className="eyebrow">Default locale</dt><dd className="mt-1">English (en)</dd></div>
        </dl>
      </section>
      <section className="card space-y-3 p-5">
        <h2 className="serif text-2xl">Safe operations</h2>
        <p className="text-sm leading-6 text-muted">Administrator membership is managed separately from regular profiles. Role changes are audited; the database blocks removal of the final active Super Admin. Editorial content requires a distinct review and publication step.</p>
        <div className="flex flex-wrap gap-4 text-sm">
          <Link className="text-accent-strong underline underline-offset-4" href="/admin/administrators">Manage administrators</Link>
          <Link className="text-accent-strong underline underline-offset-4" href="/admin/activity">View audit history</Link>
          <Link className="text-accent-strong underline underline-offset-4" href="/admin/content">Edit public site content</Link>
        </div>
      </section>
      <p className="text-xs leading-5 text-muted">Apply database changes only with a reviewed Supabase migration. This screen intentionally does not expose direct database or authentication settings.</p>
    </div>
  );
}
