'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  publishDeenEntry,
  publishSunnahEntry,
  reviewDeenEntry,
  reviewSunnahEntry,
  unpublishDeenEntry,
  unpublishSunnahEntry,
} from '@/app/actions';
import { Button, EmptyState, Textarea, useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

type Role = 'super_admin' | 'content_admin' | 'reviewer';
type ReviewItem = { id: string; kind: 'dhikr' | 'dua' | 'sunnah'; title: string; status: string; reference: string; updated_at: string };

export default function AdminReviewsPage() {
  const toast = useToast();
  const [role, setRole] = useState<Role | null>(null);
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const sb = createClient();
    const [roleResult, deenEntries, deenTranslations, deenSources, sunnahEntries] = await Promise.all([
      sb.rpc('current_admin_role'),
      sb.from('deen_entries').select('id,content_type,slug,status,updated_at').is('deleted_at', null).order('updated_at', { ascending: false }).limit(200),
      sb.from('deen_entry_translations').select('entry_id,title').eq('locale', 'en'),
      sb.from('deen_source_references').select('entry_id,reference_text'),
      sb.from('sunnah_entries').select('id,title,status,reference,updated_at').is('deleted_at', null).order('updated_at', { ascending: false }).limit(200),
    ]);
    const error = roleResult.error || deenEntries.error || deenTranslations.error || deenSources.error || sunnahEntries.error;
    if (error) {
      console.error('[admin-reviews-load]', error);
      toast('error', 'Could not load the review queue.');
      return;
    }
    if (roleResult.data === 'super_admin' || roleResult.data === 'content_admin' || roleResult.data === 'reviewer') setRole(roleResult.data);
    const translations = new Map((deenTranslations.data ?? []).map((row) => [row.entry_id, row.title]));
    const sources = new Map((deenSources.data ?? []).map((row) => [row.entry_id, row.reference_text]));
    const deenItems = (deenEntries.data ?? []).map((row) => ({
      id: row.id,
      kind: row.content_type as 'dhikr' | 'dua',
      title: translations.get(row.id) ?? row.slug,
      status: row.status,
      reference: sources.get(row.id) ?? 'No source entered',
      updated_at: row.updated_at,
    }));
    const sunnahItems = (sunnahEntries.data ?? []).map((row) => ({
      id: row.id,
      kind: 'sunnah' as const,
      title: row.title,
      status: row.status,
      reference: row.reference,
      updated_at: row.updated_at,
    }));
    setItems([...deenItems, ...sunnahItems].sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
  };
  useEffect(() => { void load(); }, []);

  const run = async (item: ReviewItem, action: 'approve' | 'reject' | 'publish' | 'unpublish') => {
    setBusy(true);
    const result = action === 'approve' || action === 'reject'
      ? item.kind === 'sunnah'
        ? await reviewSunnahEntry(item.id, action === 'approve' ? 'approved' : 'rejected', comments[item.id] ?? '')
        : await reviewDeenEntry(item.id, action === 'approve' ? 'approved' : 'rejected', comments[item.id] ?? '')
      : action === 'publish'
        ? item.kind === 'sunnah' ? await publishSunnahEntry(item.id) : await publishDeenEntry(item.id)
        : item.kind === 'sunnah' ? await unpublishSunnahEntry(item.id) : await unpublishDeenEntry(item.id);
    setBusy(false);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    toast('ok', `Entry ${action === 'approve' ? 'approved' : action === 'reject' ? 'returned for editing' : `${action}ed`}.`);
    await load();
  };

  const visible = items.filter((item) => ['review', 'in_review', 'approved', 'published'].includes(item.status));
  return (
    <div className="animate-rise space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow">Editorial workflow</p><h1 className="serif mt-1 text-4xl">Content reviews</h1></div><Link href="/admin" className="text-sm text-accent-strong underline underline-offset-4">Admin dashboard</Link></header>
      <p className="max-w-3xl text-sm leading-6 text-muted">Reviewers can approve or return submitted items. Only Super Admins can publish or unpublish. Approval records verification; publication still requires complete content and source references.</p>
      {visible.length === 0 ? <EmptyState title="The review queue is clear">New submissions will appear here.</EmptyState> : (
        <ul className="space-y-3">
          {visible.map((item) => (
            <li key={`${item.kind}:${item.id}`} className="card flex flex-col gap-4 p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0"><p className="eyebrow">{item.kind} · {item.status}</p><h2 className="mt-1 font-medium">{item.title}</h2><p className="mt-1 text-xs text-muted">{item.reference}</p></div>
              <div className="flex flex-wrap gap-2">
                {role !== 'content_admin' && ['review', 'in_review'].includes(item.status) && <>
                  <Button size="sm" onClick={() => void run(item, 'approve')} loading={busy}>Approve</Button>
                  <Button size="sm" onClick={() => void run(item, 'reject')} loading={busy}>Return</Button>
                </>}
                {role === 'super_admin' && item.status === 'approved' && <Button size="sm" onClick={() => void run(item, 'publish')} loading={busy}>Publish</Button>}
                {role === 'super_admin' && item.status === 'published' && <Button size="sm" onClick={() => void run(item, 'unpublish')} loading={busy}>Unpublish</Button>}
                <Link className="inline-flex h-8 items-center rounded-md border border-accent/35 bg-elevated px-3 text-[13px] text-fg hover:border-accent/65" href={item.kind === 'sunnah' ? '/admin/sunnah' : `/admin/${item.kind}`}>Open editor</Link>
              </div>
              </div>
              {['review', 'in_review'].includes(item.status) && <Textarea aria-label={`Reviewer comments for ${item.title}`} maxLength={2000} placeholder="Optional reviewer note" value={comments[item.id] ?? ''} onChange={(event) => setComments((current) => ({ ...current, [item.id]: event.target.value }))} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
