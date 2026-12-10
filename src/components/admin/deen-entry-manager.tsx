'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  publishDeenEntry,
  reviewDeenEntry,
  saveDeenEntry,
  softDeleteDeenEntry,
  submitDeenEntryForReview,
  unpublishDeenEntry,
} from '@/app/actions';
import { Button, EmptyState, Field, Input, Select, Textarea, useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { VersionHistory } from '@/components/admin/version-history';

type ContentType = 'dhikr' | 'dua';
type Role = 'super_admin' | 'content_admin' | 'reviewer';
type Category = { id: string; slug: string; name: string };
type EntryRecord = {
  id: string;
  category_id: string;
  slug: string;
  status: string;
  recommended_repetitions: number | null;
  counter_enabled: boolean;
  timing: string;
  recommended_time: string;
  virtue_description: string;
  virtue_reference: string;
};
type TranslationRecord = {
  entry_id: string;
  title: string;
  short_description: string;
  arabic_text: string;
  transliteration: string;
  translation: string;
  explanation: string;
  context: string;
  usage_notes: string;
};
type SourceRecord = {
  entry_id: string;
  source_type: 'quran' | 'hadith' | 'scholarly_work' | 'other';
  source_name: string;
  source_work: string;
  chapter: string;
  narrator: string;
  surah_name: string;
  surah_number: number | null;
  ayah_number: number | null;
  reference_text: string;
  edition: string;
  numbering_system: string;
  translator: string;
  author: string;
  publication_details: string;
  verification_notes: string;
  source_url: string | null;
};
type GradeRecord = { grade: 'sahih' | 'hasan' | 'daif' | 'mawdu' | 'other'; scholar_name: string; opinion: string };
type Editor = Omit<EntryRecord, 'status'> & TranslationRecord & Omit<SourceRecord, 'entry_id'> & {
  content_type: ContentType;
  locale: string;
  grade: GradeRecord['grade'] | '';
  scholar_name: string;
  grading_opinion: string;
};

const blank = (contentType: ContentType): Editor => ({
  id: '', content_type: contentType, category_id: '', slug: '',
  recommended_repetitions: null, counter_enabled: contentType === 'dhikr',
  timing: '', recommended_time: '', virtue_description: '', virtue_reference: '',
  entry_id: '', title: '', short_description: '', arabic_text: '', transliteration: '',
  translation: '', explanation: '', context: '', usage_notes: '', locale: 'en',
  source_type: contentType === 'dhikr' ? 'hadith' : 'other', source_name: '', source_work: '', chapter: '', narrator: '',
  surah_name: '', surah_number: null, ayah_number: null, reference_text: '',
  edition: '', numbering_system: '', translator: '', author: '', publication_details: '',
  verification_notes: '', source_url: null, grade: '', scholar_name: '', grading_opinion: '',
});

export function DeenEntryManager({ contentType }: { contentType: ContentType }) {
  const toast = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [entries, setEntries] = useState<EntryRecord[]>([]);
  const [translations, setTranslations] = useState<Map<string, TranslationRecord>>(new Map());
  const [sources, setSources] = useState<Map<string, SourceRecord>>(new Map());
  const [grades, setGrades] = useState<Map<string, GradeRecord>>(new Map());
  const [role, setRole] = useState<Role | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const sb = createClient();
    const [roleResult, categoriesResult, entriesResult, translationsResult, sourcesResult, gradesResult] = await Promise.all([
      sb.rpc('current_admin_role'),
      sb.from('deen_categories').select('id,slug,display_order').eq('content_type', contentType).is('deleted_at', null).order('display_order'),
      sb.from('deen_entries').select('id,category_id,slug,status,recommended_repetitions,counter_enabled,timing,recommended_time,virtue_description,virtue_reference').eq('content_type', contentType).is('deleted_at', null).order('updated_at', { ascending: false }),
      sb.from('deen_entry_translations').select('entry_id,title,short_description,arabic_text,transliteration,translation,explanation,context,usage_notes').eq('locale', 'en'),
      sb.from('deen_source_references').select('entry_id,source_type,source_name,source_work,chapter,narrator,surah_name,surah_number,ayah_number,reference_text,edition,numbering_system,translator,author,publication_details,verification_notes,source_url'),
      sb.from('deen_grading_opinions').select('entry_id,grade,scholar_name,opinion'),
    ]);
    const error = roleResult.error || categoriesResult.error || entriesResult.error || translationsResult.error || sourcesResult.error || gradesResult.error;
    if (error) {
      console.error('[deen-admin-load]', error);
      toast('error', 'Could not load Deen editorial content.');
      return;
    }
    if (roleResult.data === 'super_admin' || roleResult.data === 'content_admin' || roleResult.data === 'reviewer') setRole(roleResult.data);
    const categoryRows = (categoriesResult.data ?? []) as Omit<Category, 'name'>[];
    const { data: names, error: namesError } = await sb.from('deen_category_translations').select('category_id,name').eq('locale', 'en');
    if (namesError) {
      console.error('[deen-admin-categories]', namesError);
      toast('error', 'Could not load Deen category names.');
      return;
    }
    const nameMap = new Map((names ?? []).map((row) => [row.category_id, row.name]));
    setCategories(categoryRows.map((row) => ({ ...row, name: nameMap.get(row.id) ?? row.slug })));
    setEntries((entriesResult.data ?? []) as EntryRecord[]);
    setTranslations(new Map(((translationsResult.data ?? []) as TranslationRecord[]).map((row) => [row.entry_id, row])));
    setSources(new Map(((sourcesResult.data ?? []) as SourceRecord[]).map((row) => [row.entry_id, row])));
    setGrades(new Map(((gradesResult.data ?? []) as (GradeRecord & { entry_id: string })[]).map((row) => [row.entry_id, row])));
  };

  useEffect(() => { void load(); }, [contentType]);

  const edit = (entry?: EntryRecord) => {
    if (!entry) {
      setEditor({ ...blank(contentType), category_id: categories[0]?.id ?? '' });
      return;
    }
    const translation = translations.get(entry.id);
    const source = sources.get(entry.id);
    const grade = grades.get(entry.id);
    setEditor({
      ...blank(contentType),
      ...entry,
      entry_id: entry.id,
      id: entry.id,
      locale: 'en',
      ...(translation ?? {}),
      ...(source ?? {}),
      grade: grade?.grade ?? '',
      scholar_name: grade?.scholar_name ?? '',
      grading_opinion: grade?.opinion ?? '',
      source_url: source?.source_url ?? '',
    });
  };

  const save = async () => {
    if (!editor) return;
    setBusy(true);
    const result = await saveDeenEntry({
      ...editor,
      id: editor.id || undefined,
      source_url: editor.source_url ?? '',
      source_name: contentType === 'dhikr' && !editor.source_name.trim()
        ? editor.source_type === 'quran' ? 'Qur’an' : 'Hadith'
        : editor.source_name,
      recommended_repetitions: editor.recommended_repetitions === null ? null : Number(editor.recommended_repetitions),
      surah_number: editor.surah_number === null ? null : Number(editor.surah_number),
      ayah_number: editor.ayah_number === null ? null : Number(editor.ayah_number),
      grade: editor.grade || null,
    });
    setBusy(false);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    toast('ok', 'Entry saved as a draft or updated without changing its workflow state.');
    setEditor(null);
    await load();
  };

  const workflow = async (entry: EntryRecord, task: 'submit' | 'approve' | 'reject' | 'publish' | 'unpublish' | 'archive') => {
    setBusy(true);
    const result = task === 'submit'
      ? await submitDeenEntryForReview(entry.id)
      : task === 'approve' || task === 'reject'
        ? await reviewDeenEntry(entry.id, task === 'approve' ? 'approved' : 'rejected')
        : task === 'publish'
          ? await publishDeenEntry(entry.id)
          : task === 'unpublish'
            ? await unpublishDeenEntry(entry.id)
            : await softDeleteDeenEntry(entry.id);
    setBusy(false);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    toast('ok', task === 'archive' ? 'Entry archived.' : `Entry ${task === 'submit' ? 'submitted for review' : task === 'publish' ? 'published' : task === 'unpublish' ? 'unpublished' : `${task}d`}.`);
    await load();
  };

  const field = (key: keyof Editor, label: string, area = false, placeholder?: string) => (
    <Field key={key} label={label}>
      {(id) => area
        ? <Textarea id={id} placeholder={placeholder} value={String(editor?.[key] ?? '')} onChange={(event) => setEditor((current) => current ? { ...current, [key]: event.target.value } : current)} />
        : <Input id={id} placeholder={placeholder} value={String(editor?.[key] ?? '')} onChange={(event) => setEditor((current) => current ? { ...current, [key]: event.target.value } : current)} />}
    </Field>
  );

  return (
    <div className="animate-rise space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="eyebrow">Editorial workspace</p><h1 className="serif mt-1 text-4xl">{contentType === 'dhikr' ? 'Dhikr Library' : 'Dua Library'}</h1></div>
        <div className="flex gap-2"><Link href="/admin/categories" className="inline-flex h-10 items-center text-sm text-accent-strong underline underline-offset-4">Manage categories</Link>{role !== 'reviewer' && <Button variant="primary" onClick={() => edit()}>New entry</Button>}</div>
      </header>
      {categories.length === 0 && <p className="rounded-lg border border-accent/20 bg-elevated p-4 text-sm text-muted">Create an active category before adding entries.</p>}
      {entries.length === 0 ? <EmptyState title={`No ${contentType} entries yet`} /> : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {entries.map((entry) => {
            const title = translations.get(entry.id)?.title ?? entry.slug;
            const canEdit = role === 'super_admin' || (role === 'content_admin' && ['draft', 'rejected', 'unpublished'].includes(entry.status));
            return (
              <li key={entry.id} className="card space-y-3 p-4">
                <div><p className="eyebrow">{categories.find((category) => category.id === entry.category_id)?.name ?? 'Uncategorised'} · {entry.status}</p><h2 className="mt-1 font-medium">{title}</h2></div>
                <div className="flex flex-wrap gap-2">
                  {canEdit && <Button size="sm" onClick={() => edit(entry)}>Edit</Button>}
                  {role !== 'reviewer' && ['draft', 'rejected', 'unpublished'].includes(entry.status) && <Button size="sm" onClick={() => void workflow(entry, 'submit')} loading={busy}>Submit for review</Button>}
                  {role !== 'content_admin' && entry.status === 'in_review' && <>
                    <Button size="sm" onClick={() => void workflow(entry, 'approve')} loading={busy}>Approve</Button>
                    <Button size="sm" onClick={() => void workflow(entry, 'reject')} loading={busy}>Reject</Button>
                  </>}
                  {role === 'super_admin' && entry.status === 'approved' && <Button size="sm" onClick={() => void workflow(entry, 'publish')} loading={busy}>Publish</Button>}
                  {role === 'super_admin' && entry.status === 'published' && <Button size="sm" onClick={() => void workflow(entry, 'unpublish')} loading={busy}>Unpublish</Button>}
                  {role !== 'reviewer' && entry.status !== 'published' && <Button size="sm" onClick={() => {
                    if (window.confirm('Move this entry to the archive?')) void workflow(entry, 'archive');
                  }} loading={busy}>Archive</Button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editor && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-3 sm:p-8">
          <section role="dialog" aria-modal="true" aria-label="Edit Deen content" className="mx-auto max-w-5xl space-y-5 rounded-lg border border-line/15 bg-surface p-5 sm:p-7">
            <header className="flex justify-between gap-3"><div><p className="eyebrow">Draft editor · Arabic and sources required for publication</p><h2 className="serif text-3xl">{editor.id ? 'Edit entry' : 'New entry'}</h2></div><Button onClick={() => setEditor(null)}>Close</Button></header>
            {contentType === 'dhikr' ? (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Category">{(id) => <Select id={id} value={editor.category_id} onChange={(event) => setEditor({ ...editor, category_id: event.target.value })}><option value="">Select category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select>}</Field>
              {field('title', 'English title')}
              {field('short_description', 'Short description', true)}
              {field('arabic_text', 'Arabic text', true)}
              {field('transliteration', 'Transliteration', true)}
              {field('translation', 'English translation', true)}
              <Field label="Recommended repetition count (sourced)">{(id) => <Input id={id} type="number" min="1" max="10000" value={editor.recommended_repetitions ?? ''} onChange={(event) => setEditor({ ...editor, recommended_repetitions: event.target.value ? Number(event.target.value) : null })} />}</Field>
              <Field label="Enable counter">{(id) => <Select id={id} value={String(editor.counter_enabled)} onChange={(event) => setEditor({ ...editor, counter_enabled: event.target.value === 'true' })}><option value="true">Yes</option><option value="false">No</option></Select>}</Field>
              {field('recommended_time', 'Suggested time', false, 'Morning, evening, after salah, etc.')}
              {field('virtue_description', 'Virtue / benefit (optional)', true)}
              <Field label="Reference type">{(id) => <Select id={id} value={editor.source_type} onChange={(event) => setEditor({ ...editor, source_type: event.target.value as Editor['source_type'] })}>
                {!['quran', 'hadith'].includes(editor.source_type) && <option value={editor.source_type}>{editor.source_type.replace(/_/g, ' ')}</option>}
                <option value="quran">Qur’an</option><option value="hadith">Hadith</option>
              </Select>}</Field>
              {field('reference_text', 'Reference (Qur’an or Hadith source)')}
            </div>
            ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-4">
                <Field label="Category">{(id) => <Select id={id} value={editor.category_id} onChange={(event) => setEditor({ ...editor, category_id: event.target.value })}><option value="">Select category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select>}</Field>
                {field('title', 'English title')}{field('slug', 'Slug (optional)')}
                {field('short_description', 'Short description', true)}
                {field('arabic_text', 'Arabic text', true)}{field('transliteration', 'Transliteration', true)}
                {field('translation', 'English translation', true)}
                {field('explanation', 'Explanation', true)}
                {contentType === 'dua' && field('context', 'Context', true)}
                {field('usage_notes', 'Practice notes', true)}
                {contentType === 'dua' && field('timing', 'Timing and context', true)}
                {field('recommended_time', 'Suggested time')}
                {field('virtue_description', 'Virtue / benefit', true)}
                {field('virtue_reference', 'Virtue reference')}
              </div>
              <div className="space-y-4">
                <Field label="Source type">{(id) => <Select id={id} value={editor.source_type} onChange={(event) => setEditor({ ...editor, source_type: event.target.value as Editor['source_type'] })}><option value="other">Other</option><option value="quran">Qur’an</option><option value="hadith">Hadith</option><option value="scholarly_work">Scholarly work</option></Select>}</Field>
                {field('source_name', 'Source name')}
                {field('source_work', 'Work / collection')}
                {field('chapter', 'Chapter')}
                {field('narrator', 'Narrator')}
                {field('surah_name', 'Surah name')}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Surah number">{(id) => <Input id={id} type="number" min="1" max="114" value={editor.surah_number ?? ''} onChange={(event) => setEditor({ ...editor, surah_number: event.target.value ? Number(event.target.value) : null })} />}</Field>
                  <Field label="Ayah number">{(id) => <Input id={id} type="number" min="1" value={editor.ayah_number ?? ''} onChange={(event) => setEditor({ ...editor, ayah_number: event.target.value ? Number(event.target.value) : null })} />}</Field>
                </div>
                {field('reference_text', 'Reference / numbering')}
                {field('edition', 'Edition')}
                {field('numbering_system', 'Numbering system')}
                {field('translator', 'Translator')}
                {field('author', 'Author')}
                {field('publication_details', 'Publication details')}
                {field('source_url', 'Source URL (HTTPS)')}
                {field('verification_notes', 'Verification notes', true)}
                <Field label="Grading (optional)">{(id) => <Select id={id} value={editor.grade} onChange={(event) => setEditor({ ...editor, grade: event.target.value as Editor['grade'] })}><option value="">Not supplied</option><option value="sahih">Sahih</option><option value="hasan">Hasan</option><option value="daif">Da'if</option><option value="mawdu">Mawdu</option><option value="other">Other</option></Select>}</Field>
                {field('scholar_name', 'Scholar / grading authority')}
                {field('grading_opinion', 'Grading note', true)}
              </div>
            </div>
            )}
            <p className="text-xs leading-5 text-muted">Only the source reference is required at draft save. Approval marks the entry as verified; publish requires a complete English entry, Arabic text, and a source reference.</p>
            {editor.id && <VersionHistory entryId={editor.id} kind="deen" />}
            <footer className="flex gap-2"><Button variant="primary" onClick={() => void save()} loading={busy}>Save draft</Button><Button onClick={() => setEditor(null)}>Cancel</Button></footer>
          </section>
        </div>
      )}
    </div>
  );
}
