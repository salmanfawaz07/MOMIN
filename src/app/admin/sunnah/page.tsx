'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  publishSunnahEntry,
  reviewSunnahEntry,
  saveSunnahCategory,
  saveSunnahEntry,
  softDeleteSunnahEntry,
  submitSunnahEntryForReview,
  unpublishSunnahEntry,
} from '@/app/actions';
import { Button, EmptyState, Field, Input, Select, Textarea, useToast } from '@/components/ui';
import { VersionHistory } from '@/components/admin/version-history';
import { createClient } from '@/lib/supabase/client';
import type { SunnahCategory, SunnahEntry } from '@/lib/types';

type Role = 'super_admin' | 'content_admin' | 'reviewer';
type Editor = {
  id?: string;
  category_id: string;
  title: string;
  slug: string;
  short_description: string;
  detailed_explanation: string;
  practice_guidance: string;
  arabic: string;
  english: string;
  source_book: string;
  hadith_number: string;
  reference: string;
  source_url: string;
  grading: string;
  scholarly_notes: string;
  source_type: 'quran' | 'hadith' | 'scholarly_explanation' | 'other';
  chapter: string;
  narrator: string;
  arabic_source_reference: string;
  english_source_reference: string;
  grading_authority: string;
  verification_notes: string;
  tags: string;
  when_to_practice: string;
  reward_text: string;
  reward_reference: string;
  status: 'draft' | 'review' | 'approved' | 'rejected' | 'published' | 'unpublished' | 'archived';
};

const empty: Editor = {
  category_id: '', title: '', slug: '', short_description: '',
  detailed_explanation: '', practice_guidance: '', arabic: '', english: '',
  source_book: '', hadith_number: '', reference: '', source_url: '', grading: '', scholarly_notes: '',
  source_type: 'hadith', chapter: '', narrator: '',
  arabic_source_reference: '', english_source_reference: '', grading_authority: '',
  verification_notes: '', tags: '',
  when_to_practice: '', reward_text: '', reward_reference: '', status: 'draft',
};

export default function SunnahAdminPage() {
  const toast = useToast();
  const [categories, setCategories] = useState<SunnahCategory[]>([]);
  const [entries, setEntries] = useState<SunnahEntry[]>([]);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryDescription, setCategoryDescription] = useState('');
  const [role, setRole] = useState<Role | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const sb = createClient();
    const [roleResult, categoriesResult, entriesResult] = await Promise.all([
      sb.rpc('current_admin_role'),
      sb.from('sunnah_categories').select('*').order('position').order('name'),
      sb.from('sunnah_entries').select('*').is('deleted_at', null).order('updated_at', { ascending: false }),
    ]);
    if (roleResult.error || categoriesResult.error || entriesResult.error) {
      console.error('[sunnah-admin-load]', roleResult.error ?? categoriesResult.error ?? entriesResult.error);
      toast('error', 'Could not load Sunnah editorial content.');
      return;
    }
    if (roleResult.data === 'super_admin' || roleResult.data === 'content_admin' || roleResult.data === 'reviewer') {
      setRole(roleResult.data);
    }
    setCategories((categoriesResult.data ?? []) as SunnahCategory[]);
    setEntries((entriesResult.data ?? []) as unknown as SunnahEntry[]);
  };

  useEffect(() => { void load(); }, []);

  const edit = (entry: SunnahEntry) => {
    setEditor({
      id: entry.id,
      category_id: entry.category_id ?? '',
      title: entry.title,
      slug: entry.slug ?? '',
      short_description: entry.short_description,
      detailed_explanation: entry.detailed_explanation,
      practice_guidance: entry.practice_guidance,
      arabic: entry.arabic,
      english: entry.english,
      source_book: entry.source_book,
      hadith_number: entry.hadith_number ?? '',
      reference: entry.reference,
      source_url: entry.source_url ?? '',
      grading: entry.grading,
      scholarly_notes: entry.scholarly_notes ?? '',
      source_type: entry.source_type ?? 'other',
      chapter: entry.chapter ?? '',
      narrator: entry.narrator ?? '',
      arabic_source_reference: entry.arabic_source_reference ?? '',
      english_source_reference: entry.english_source_reference ?? '',
      grading_authority: entry.grading_authority ?? '',
      verification_notes: entry.verification_notes ?? '',
      tags: (entry.tags ?? []).join(', '),
      when_to_practice: entry.when_to_practice ?? '',
      reward_text: entry.reward_text ?? '',
      reward_reference: entry.reward_reference ?? '',
      status: entry.status ?? 'draft',
    });
  };

  const save = async () => {
    if (!editor) return;
    setBusy(true);
    const result = await saveSunnahEntry({
      ...editor,
      reference: editor.reference || [editor.source_book, editor.hadith_number].filter(Boolean).join(' '),
    });
    setBusy(false);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    toast('ok', 'Sunnah content saved without changing its workflow state.');
    setEditor(null);
    await load();
  };

  const addCategory = async () => {
    setBusy(true);
    const result = await saveSunnahCategory({ name: categoryName, description: categoryDescription });
    setBusy(false);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    setCategoryName('');
    setCategoryDescription('');
    await load();
    toast('ok', 'Category added');
  };

  const runWorkflow = async (entry: SunnahEntry, task: 'submit' | 'approve' | 'reject' | 'publish' | 'unpublish' | 'delete') => {
    setBusy(true);
    const result = task === 'submit'
      ? await submitSunnahEntryForReview(entry.id)
      : task === 'approve' || task === 'reject'
        ? await reviewSunnahEntry(entry.id, task === 'approve' ? 'approved' : 'rejected')
        : task === 'publish'
          ? await publishSunnahEntry(entry.id)
          : task === 'unpublish'
            ? await unpublishSunnahEntry(entry.id)
            : await softDeleteSunnahEntry(entry.id);
    setBusy(false);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    const outcome = {
      submit: 'submitted for review',
      approve: 'approved',
      reject: 'returned for editing',
      publish: 'published',
      unpublish: 'unpublished',
      delete: 'moved to the archive',
    }[task];
    toast('ok', `Entry ${outcome}.`);
    await load();
  };

  const field = (key: keyof Editor, label: string, area = false) => (
    <Field key={key} label={label}>
      {(id) => area
        ? <Textarea id={id} value={String(editor?.[key] ?? '')} onChange={(e) => setEditor((value) => value ? { ...value, [key]: e.target.value } : value)} />
        : <Input id={id} value={String(editor?.[key] ?? '')} onChange={(e) => setEditor((value) => value ? { ...value, [key]: e.target.value } : value)} />}
    </Field>
  );

  return (
    <div className="animate-rise space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="eyebrow">Editorial workspace</p><h1 className="serif mt-1 text-4xl">Sunnah Library</h1></div>
        <Link href="/deen/sunnah" className="text-sm text-accent-strong underline underline-offset-4">View library</Link>
      </div>

      {role !== 'reviewer' && (
        <section className="card space-y-3 p-5">
          <h2 className="serif text-2xl">Add a category</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category name">{(id) => <Input id={id} value={categoryName} onChange={(e) => setCategoryName(e.target.value)} />}</Field>
            <Field label="Description">{(id) => <Input id={id} value={categoryDescription} onChange={(e) => setCategoryDescription(e.target.value)} />}</Field>
          </div>
          <Button onClick={addCategory} loading={busy} disabled={!categoryName.trim()}>Add category</Button>
          <p className="text-xs text-muted">Categories are descriptive; they do not imply a ruling or authenticity grade.</p>
        </section>
      )}

      <section className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="eyebrow">Entries · {entries.length}</h2>
        {role !== 'reviewer' && <Button variant="primary" onClick={() => setEditor({ ...empty, category_id: categories[0]?.id ?? '' })}>New entry</Button>}
      </section>

      {entries.length === 0 ? <EmptyState title="No entries yet" /> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {entries.map((entry) => {
            const canEdit = role === 'super_admin' || (role === 'content_admin' && ['draft', 'rejected', 'unpublished'].includes(entry.status ?? 'draft'));
            return (
              <li key={entry.id} className="card space-y-3 p-4">
                <div className="min-w-0">
                  <p className="eyebrow">{entry.category} · {entry.status} · {entry.verification_status ?? 'unverified'}</p>
                  <h3 className="mt-1 font-medium">{entry.title}</h3>
                  <p className="mt-1 text-xs text-muted">{entry.reference} · {entry.grading || 'No grade entered'}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canEdit && <Button size="sm" onClick={() => edit(entry)}>Edit</Button>}
                  {role !== 'reviewer' && ['draft', 'rejected', 'unpublished'].includes(entry.status ?? '') && (
                    <Button size="sm" onClick={() => void runWorkflow(entry, 'submit')} loading={busy}>Submit for review</Button>
                  )}
                  {role !== 'content_admin' && entry.status === 'review' && <>
                    <Button size="sm" onClick={() => void runWorkflow(entry, 'approve')} loading={busy}>Approve</Button>
                    <Button size="sm" onClick={() => void runWorkflow(entry, 'reject')} loading={busy}>Reject</Button>
                  </>}
                  {role === 'super_admin' && entry.status === 'approved' && (
                    <Button size="sm" onClick={() => void runWorkflow(entry, 'publish')} loading={busy}>Publish</Button>
                  )}
                  {role === 'super_admin' && entry.status === 'published' && (
                    <Button size="sm" onClick={() => void runWorkflow(entry, 'unpublish')} loading={busy}>Unpublish</Button>
                  )}
                  {role !== 'reviewer' && entry.status !== 'published' && (
                    <Button size="sm" onClick={() => {
                      if (window.confirm('Move this entry to the archive?')) void runWorkflow(entry, 'delete');
                    }} loading={busy}>Archive</Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editor && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-3 sm:p-8">
          <section role="dialog" aria-modal="true" aria-label="Edit Sunnah content" className="mx-auto max-w-3xl space-y-4 rounded-lg border border-line/15 bg-surface p-5 sm:p-7">
            <div className="flex justify-between gap-3">
              <div><p className="eyebrow">Editorial workflow · {editor.status}</p><h2 className="serif text-3xl">{editor.id ? 'Edit entry' : 'New entry'}</h2></div>
              <Button onClick={() => setEditor(null)}>Close</Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category">{(id) => <Select id={id} value={editor.category_id} onChange={(e) => setEditor({ ...editor, category_id: e.target.value })}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select>}</Field>
              {field('title', 'Title')}
              {field('short_description', 'Short description', true)}
              {field('arabic', 'Arabic text (only from verified source)', true)}
              {field('english', 'Translation (retain attribution)', true)}
              {field('practice_guidance', 'Practical guidance', true)}
              <div className="sm:col-span-2">
                <p className="mb-2 text-sm font-medium">Hadith reference (collection and number)</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Collection">{(id) => <Input id={id} value={editor.source_book} onChange={(event) => {
                    const sourceBook = event.target.value;
                    setEditor({ ...editor, source_book: sourceBook, reference: [sourceBook, editor.hadith_number].filter(Boolean).join(' ') });
                  }} />}</Field>
                  <Field label="Hadith number">{(id) => <Input id={id} value={editor.hadith_number} onChange={(event) => {
                    const hadithNumber = event.target.value;
                    setEditor({ ...editor, hadith_number: hadithNumber, reference: [editor.source_book, hadithNumber].filter(Boolean).join(' ') });
                  }} />}</Field>
                </div>
              </div>
              {field('grading', 'Authenticity (Sahih, Hasan, etc.)')}
              <Field label="Reward (optional; only if authentically sourced)" className="sm:col-span-2">
                {(id) => <Textarea id={id} value={editor.reward_text} onChange={(event) => setEditor({ ...editor, reward_text: event.target.value })} />}
              </Field>
              <Field label="Reward source reference (optional)">
                {(id) => <Input id={id} value={editor.reward_reference} onChange={(event) => setEditor({ ...editor, reward_reference: event.target.value })} />}
              </Field>
            </div>
            <p className="text-xs text-muted">Save only changes editorial content. Submit, review, approve and publish are separate workflow actions; unverified entries cannot be published.</p>
            {editor.id && <VersionHistory entryId={editor.id} kind="sunnah" />}
            <div className="flex gap-2"><Button variant="primary" onClick={() => void save()} loading={busy}>Save entry</Button><Button onClick={() => setEditor(null)}>Cancel</Button></div>
          </section>
        </div>
      )}
    </div>
  );
}
