'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { saveContent, saveSlide } from '@/app/actions';
import { useApp } from '@/components/data';
import { Button, EmptyState, Field, Input, Skeleton, Textarea, useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

type Slide = { position: number; label: string; heading: string; description: string; background_image_url: string };
type Content = { key: 'terms' | 'privacy'; title: string; body: string };

function SlideEditor({ s }: { s: Slide }) {
  const toast = useToast();
  const [v, setV] = useState(s); const [busy, setBusy] = useState(false);
  const set = (k: keyof Slide) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const save = async () => { setBusy(true); const r = await saveSlide(v); setBusy(false); r.ok ? toast('ok', `Slide ${s.position} saved`) : toast('error', r.error); };
  return (
    <section className="card space-y-4 p-5" aria-label={`Slide ${s.position}`}>
      <h2 className="eyebrow">Slide {String(s.position).padStart(2, '0')}</h2>
      <Field label="Label">{(id) => <Input id={id} maxLength={80} value={v.label} onChange={set('label')} />}</Field>
      <Field label="Heading">{(id) => <Input id={id} maxLength={200} value={v.heading} onChange={set('heading')} />}</Field>
      <Field label="Description">{(id) => <Textarea id={id} maxLength={2000} value={v.description} onChange={set('description')} />}</Field>
      <Field label="Background image URL (https, optional)">{(id) => <Input id={id} type="url" value={v.background_image_url} onChange={set('background_image_url')} />}</Field>
      <Button variant="primary" loading={busy} onClick={save}>Save</Button>
    </section>
  );
}
function ContentEditor({ c }: { c: Content }) {
  const toast = useToast();
  const [v, setV] = useState(c); const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); const r = await saveContent(v); setBusy(false); r.ok ? toast('ok', 'Saved') : toast('error', r.error); };
  return (
    <section className="card space-y-4 p-5" aria-label={c.key}>
      <h2 className="eyebrow">{c.key === 'terms' ? 'Terms' : 'Privacy'} page</h2>
      <Field label="Title">{(id) => <Input id={id} maxLength={200} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />}</Field>
      <Field label="Body">{(id) => <Textarea id={id} className="min-h-[200px]" value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} />}</Field>
      <Button variant="primary" loading={busy} onClick={save}>Save</Button>
    </section>
  );
}

export default function AdminContent() {
  const { profile } = useApp();
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [content, setContent] = useState<Content[] | null>(null);
  useEffect(() => {
    if (profile.role !== 'admin') return;
    const sb = createClient();
    sb.from('landing_slides').select('position, label, heading, description, background_image_url').order('position').then(({ data }) => setSlides((data ?? []) as Slide[]));
    sb.from('site_content').select('key, title, body').order('key').then(({ data }) => setContent((data ?? []) as Content[]));
  }, [profile.role]);
  if (profile.role !== 'admin') return <EmptyState title="Not authorised" />;
  return (
    <div className="animate-rise space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="serif text-4xl sm:text-5xl">Site content</h1><Link href="/admin/sunnah" className="text-sm text-accent-strong underline underline-offset-4">Manage Sunnah library</Link></div>
      {!slides || !content ? <Skeleton className="h-64" /> : <div className="grid gap-5 lg:grid-cols-2">{slides.map((s) => <SlideEditor key={s.position} s={s} />)}{content.map((c) => <ContentEditor key={c.key} c={c} />)}</div>}
    </div>
  );
}
