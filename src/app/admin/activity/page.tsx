'use client';

import { useEffect, useState } from 'react';
import { EmptyState, useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

type Audit = {
  id: string;
  actor_id: string | null;
  entity_table: string;
  entity_id: string | null;
  action: string;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  created_at: string;
};

export default function ActivityPage() {
  const toast = useToast();
  const [rows, setRows] = useState<Audit[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const { data, error } = await createClient().from('deen_audit_logs')
      .select('id,actor_id,entity_table,entity_id,action,before_data,after_data,created_at')
      .order('created_at', { ascending: false }).limit(200);
    if (error) {
      console.error('[admin-audit-load]', error);
      toast('error', 'Could not load the activity log.');
    } else {
      setRows((data ?? []) as Audit[]);
    }
    setLoading(false);
  };
  useEffect(() => { void load(); }, []);

  return (
    <div className="animate-rise space-y-6">
      <header><p className="eyebrow">Super Admin only · latest 200 events</p><h1 className="serif mt-1 text-4xl">Activity logs</h1><p className="mt-2 text-sm text-muted">Editorial, review, publication, media and administrator changes are recorded with before/after snapshots.</p></header>
      {loading ? <p className="text-sm text-muted">Loading audit history…</p> : rows.length === 0 ? <EmptyState title="No activity recorded yet" /> : (
        <ol className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="card p-4">
              <div className="flex flex-col justify-between gap-2 sm:flex-row">
                <div><p className="eyebrow">{row.action} · {row.entity_table}</p><p className="mt-1 text-sm">Record {row.entity_id ?? 'not available'}</p><p className="mt-1 text-xs text-muted">Actor {row.actor_id ?? 'system'} · {new Date(row.created_at).toLocaleString()}</p></div>
                <details className="max-w-2xl text-sm">
                  <summary className="cursor-pointer text-accent-strong">View change snapshot</summary>
                  <pre className="mt-2 max-h-80 overflow-auto rounded bg-bg p-3 text-xs leading-5 text-muted">{JSON.stringify({ before: row.before_data, after: row.after_data }, null, 2)}</pre>
                </details>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
