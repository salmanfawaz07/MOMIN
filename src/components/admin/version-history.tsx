'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

type Version = { version_number: number; snapshot: unknown; change_summary?: string; created_at: string };

export function VersionHistory({ entryId, kind }: { entryId: string; kind: 'deen' | 'sunnah' }) {
  const toast = useToast();
  const [versions, setVersions] = useState<Version[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const sb = createClient();
      const result = kind === 'deen'
        ? await sb.from('deen_entry_versions').select('version_number,snapshot,change_summary,created_at').eq('entry_id', entryId).order('version_number', { ascending: false }).limit(50)
        : await sb.from('sunnah_entry_versions').select('version_number,snapshot,created_at').eq('sunnah_entry_id', entryId).order('version_number', { ascending: false }).limit(50);
      if (!active) return;
      if (result.error) {
        console.error('[admin-version-history]', result.error);
        toast('error', 'Could not load content version history.');
      } else {
        setVersions((result.data ?? []) as Version[]);
      }
      setLoaded(true);
    };
    void load();
    return () => { active = false; };
  }, [entryId, kind, toast]);

  return (
    <section className="space-y-3 border-t border-line/10 pt-5">
      <h3 className="eyebrow">Version history</h3>
      {!loaded ? <p className="text-xs text-muted">Loading revisions…</p> : versions.length === 0
        ? <p className="text-xs text-muted">No saved revisions.</p>
        : <ol className="space-y-2">
          {versions.map((version) => (
            <li key={version.version_number} className="rounded-md border border-line/10 p-3">
              <details>
                <summary className="cursor-pointer text-sm">
                  Version {version.version_number} · {new Date(version.created_at).toLocaleString()}
                  {version.change_summary ? ` · ${version.change_summary}` : ''}
                </summary>
                <pre className="mt-2 max-h-64 overflow-auto rounded bg-bg p-3 text-xs leading-5 text-muted">{JSON.stringify(version.snapshot, null, 2)}</pre>
              </details>
            </li>
          ))}
        </ol>}
    </section>
  );
}
