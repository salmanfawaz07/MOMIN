'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, Bookmark, CheckCircle2 } from 'lucide-react';
import { useParams } from 'next/navigation';
import { recordSunnahView, setSunnahBookmark, setSunnahCompletion } from '@/app/actions';
import { useApp } from '@/components/data';
import { ManuscriptContentFrame } from '@/components/islamic-design';
import { createClient } from '@/lib/supabase/client';
import type { SunnahEntry } from '@/lib/types';
import { Button, EmptyState, useToast } from '@/components/ui';

export default function SunnahDetailPage() {
  const params = useParams<{ slug: string }>();
  const { today } = useApp();
  const toast = useToast();
  const [entry, setEntry] = useState<SunnahEntry | null>(null);
  const [bookmarked, setBookmarked] = useState(false);
  const [practicing, setPracticing] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void (async () => {
      const sb = createClient();
      const slug = String(params.slug);
      const { data, error } = await sb.from('sunnah_entries').select('*').eq('published', true).or(`slug.eq.${slug},id.eq.${slug}`).maybeSingle();
      if (!active) return;
      if (error) {
        toast('error', 'Could not load this Sunnah.');
        setLoading(false);
        return;
      }
      if (!data) {
        setLoading(false);
        return;
      }
      const item = data as unknown as SunnahEntry;
      setEntry(item);
      const [bookmark, completion] = await Promise.all([
        sb.from('user_sunnah_bookmarks').select('practicing').eq('sunnah_id', item.id).maybeSingle(),
        sb.from('user_sunnah_completions').select('sunnah_id').eq('sunnah_id', item.id).eq('local_date', today).maybeSingle(),
      ]);
      if (!active) return;
      setBookmarked(!bookmark.error && !!bookmark.data);
      setPracticing(Boolean(bookmark.data?.practicing));
      setCompleted(!completion.error && !!completion.data);
      await recordSunnahView(item.id);
      setLoading(false);
    })();
    return () => { active = false; };
  }, [params.slug, today, toast]);

  const toggleBookmark = async () => {
    if (!entry) return;
    const result = await setSunnahBookmark(entry.id, !bookmarked, practicing);
    if (!result.ok) { toast('error', result.error); return; }
    setBookmarked(!bookmarked);
  };
  const toggleCompletion = async () => {
    if (!entry) return;
    const result = await setSunnahCompletion(entry.id, today, !completed);
    if (!result.ok) { toast('error', result.error); return; }
    setCompleted(!completed);
    setPracticing(true);
    toast('ok', completed ? 'Completion removed for today' : 'Sunnah completed for today');
  };

  if (loading) return <div role="status" className="card p-6 text-sm text-muted">Loading Sunnah…</div>;
  if (!entry) return <EmptyState title="Sunnah not found" action={<Link className="text-sm text-accent-strong underline" href="/deen/sunnah">Return to Sunnah</Link>} />;
  return (
    <article className="mx-auto max-w-3xl animate-rise space-y-6">
      <Link href="/deen/sunnah" className="inline-flex items-center gap-2 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4"/>Back to Sunnah</Link>
      <header className="card manuscript-content-frame p-6 sm:p-8">
        <p className="eyebrow">{entry.category}</p>
        <h1 className="serif mt-2 text-4xl sm:text-5xl">{entry.title}</h1>
        <p className="mt-4 text-base leading-7 text-muted">{entry.short_description}</p>
      </header>
      <ManuscriptContentFrame className="card space-y-6 p-6 sm:p-8">
        <section><h2 className="eyebrow">Explanation</h2><p className="mt-3 leading-7">{entry.detailed_explanation}</p></section>
        {entry.arabic && <section className="rounded-xl border border-accent/20 bg-elevated p-5"><h2 className="eyebrow">Arabic text</h2><p dir="rtl" lang="ar" className="arabic-text mt-3 text-right text-2xl leading-10">{entry.arabic}</p></section>}
        {entry.english && <section><h2 className="eyebrow">Translation</h2><p className="mt-3 leading-7">{entry.english}</p></section>}
        <section><h2 className="eyebrow">How to practise it</h2><p className="mt-3 leading-7">{entry.practice_guidance}</p></section>
        <section className="border-t border-line/10 pt-5"><h2 className="eyebrow">Source and grading</h2><p className="mt-2 text-sm">{entry.source_book} · {entry.hadith_number || entry.reference} · {entry.grading || 'Grading not supplied'}</p>{entry.scholarly_notes && <p className="mt-2 text-sm text-muted">{entry.scholarly_notes}</p>}<a className="mt-3 inline-block text-sm text-accent-strong underline underline-offset-4" href={entry.source_url} target="_blank" rel="noreferrer">View source reference</a></section>
      </ManuscriptContentFrame>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={toggleCompletion}><CheckCircle2 className="h-4 w-4"/>{completed?'Completed today — undo':'Mark completed today'}</Button>
        <Button onClick={toggleBookmark}><Bookmark className={`h-4 w-4 ${bookmarked?'fill-current':''}`}/>{bookmarked?'Bookmarked':'Bookmark'}</Button>
      </div>
    </article>
  );
}
