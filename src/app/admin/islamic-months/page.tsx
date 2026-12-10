'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Eye, EyeOff, Plus, Save, Send, Trash2 } from 'lucide-react';
import {
  deleteIslamicMonthContent,
  publishIslamicMonthContent,
  saveIslamicMonthContent,
  unpublishIslamicMonthContent,
} from '@/app/actions';
import { Button, ConfirmDialog, Field, Input, Select, Skeleton, Textarea, useToast } from '@/components/ui';
import { IslamicMonthContent as IslamicMonthContentView } from '@/components/islamic-month-content';
import { createClient } from '@/lib/supabase/client';
import { ISLAMIC_MONTHS, canEditIslamicMonths, canPublishIslamicMonths, type IslamicMonthContent, type IslamicMonthVerse } from '@/lib/islamic-months';
import { cn } from '@/lib/utils';

type HadithDraft = {
  text: string;
  source: string;
  reference: string;
  grading: '' | 'sahih' | 'hasan';
  grading_authority: string;
  source_url: string;
};

type IslamicMonthDraft = Omit<Pick<IslamicMonthContent,
  'month_number' | 'month_name' | 'introduction' | 'significance' | 'focus'
  | 'recommended_practices' | 'quran_verses' | 'reminders' | 'preparation_guidance'
>, 'quran_verses'> & {
  quran_verses: IslamicMonthVerse[];
  hadiths: HadithDraft[];
};

const blankDraft = (monthNumber: number): IslamicMonthDraft => ({
  month_number: monthNumber,
  month_name: ISLAMIC_MONTHS[monthNumber - 1],
  introduction: '',
  significance: '',
  focus: '',
  recommended_practices: '',
  quran_verses: [],
  hadiths: [],
  reminders: '',
  preparation_guidance: '',
});

function draftFromRecord(record: IslamicMonthContent | undefined, monthNumber: number): IslamicMonthDraft {
  if (!record) return blankDraft(monthNumber);
  return {
    month_number: record.month_number,
    month_name: record.month_name,
    introduction: record.introduction,
    significance: record.significance,
    focus: record.focus,
    recommended_practices: record.recommended_practices,
    quran_verses: record.quran_verses.map((verse) => ({ ...verse })),
    hadiths: record.hadiths.map((hadith) => ({ ...hadith })),
    reminders: record.reminders,
    preparation_guidance: record.preparation_guidance,
  };
}

function updateListItem<T>(list: T[], index: number, value: T): T[] {
  return list.map((item, current) => current === index ? value : item);
}

export default function IslamicMonthsAdminPage() {
  const toast = useToast();
  const [records, setRecords] = useState<IslamicMonthContent[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(1);
  const [draft, setDraft] = useState<IslamicMonthDraft>(() => blankDraft(1));
  const [publicationStatus, setPublicationStatus] = useState<'draft' | 'published' | 'missing'>('missing');
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const loadGeneration = useRef(0);

  const loadRecords = async (monthNumber: number) => {
    const generation = ++loadGeneration.current;
    setLoading(true);
    setLoadError(null);
    const sb = createClient();
    const [roleResult, contentResult] = await Promise.all([
      sb.rpc('current_admin_role'),
      sb.from('islamic_month_content')
        .select('month_number,month_name,introduction,significance,focus,recommended_practices,quran_verses,hadiths,reminders,preparation_guidance,publication_status,published_at,created_at,updated_at')
        .order('month_number'),
    ]);

    if (generation !== loadGeneration.current) return;
    if (roleResult.error || contentResult.error) {
      const error = roleResult.error ?? contentResult.error;
      console.error('[admin-islamic-months]', error);
      setLoadError('Islamic month content could not be loaded. Please try again.');
      setLoading(false);
      return;
    }

    const loadedRole = roleResult.data as string | null;
    const loadedRecords = (contentResult.data ?? []) as IslamicMonthContent[];
    setRole(loadedRole);
    setRecords(loadedRecords);
    const selectedRecord = loadedRecords.find((record) => record.month_number === monthNumber);
    setDraft(draftFromRecord(selectedRecord, monthNumber));
    setPublicationStatus(selectedRecord?.publication_status ?? 'missing');
    setLoading(false);
  };

  useEffect(() => {
    void loadRecords(1);
  }, []);

  const canEdit = canEditIslamicMonths(role);
  const canPublish = canPublishIslamicMonths(role);
  const selectedRecord = records.find((record) => record.month_number === selectedMonth);

  const chooseMonth = (monthNumber: number) => {
    setSelectedMonth(monthNumber);
    setShowPreview(false);
    void loadRecords(monthNumber);
  };

  const setText = (key: 'month_name' | 'introduction' | 'significance' | 'focus' | 'preparation_guidance', value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const saveDraft = async () => {
    setBusy(true);
    try {
      const result = await saveIslamicMonthContent(draft);
      if (!result.ok) {
        toast('error', result.error);
        return false;
      }
      toast('ok', 'Draft saved.');
      await loadRecords(selectedMonth);
      return true;
    } catch (error) {
      console.error('[admin-islamic-months-save]', error);
      toast('error', 'Draft could not be saved. Please try again.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    setBusy(true);
    try {
      const saved = await saveIslamicMonthContent(draft);
      if (!saved.ok) {
        toast('error', saved.error);
        return;
      }
      const result = await publishIslamicMonthContent(selectedMonth);
      if (!result.ok) {
        toast('error', result.error);
        return;
      }
      toast('ok', 'Islamic month content published.');
      await loadRecords(selectedMonth);
    } catch (error) {
      console.error('[admin-islamic-months-publish]', error);
      toast('error', 'Content could not be published. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const unpublish = async () => {
    setBusy(true);
    try {
      const result = await unpublishIslamicMonthContent(selectedMonth);
      if (!result.ok) {
        toast('error', result.error);
        return;
      }
      toast('ok', 'Content returned to draft.');
      await loadRecords(selectedMonth);
    } catch (error) {
      console.error('[admin-islamic-months-unpublish]', error);
      toast('error', 'Content could not be unpublished. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const removeContent = async () => {
    setBusy(true);
    try {
      const result = await deleteIslamicMonthContent(selectedMonth);
      if (!result.ok) {
        toast('error', result.error);
        return;
      }
      toast('ok', 'Month content deleted.');
      setConfirmDelete(false);
      await loadRecords(selectedMonth);
    } catch (error) {
      console.error('[admin-islamic-months-delete]', error);
      toast('error', 'Content could not be deleted. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const updateVerse = (index: number, update: Partial<IslamicMonthVerse>) => {
    setDraft((current) => ({
      ...current,
      quran_verses: updateListItem(current.quran_verses, index, { ...current.quran_verses[index], ...update }),
    }));
  };

  const updateHadith = (index: number, update: Partial<HadithDraft>) => {
    setDraft((current) => ({
      ...current,
      hadiths: updateListItem(current.hadiths, index, { ...current.hadiths[index], ...update }),
    }));
  };

  if (loading && records.length === 0 && !loadError) {
    return <div className="space-y-4"><Skeleton className="h-10" /><Skeleton className="h-96" /></div>;
  }

  if (role === null || !['super_admin', 'content_admin', 'reviewer'].includes(role)) {
    return <p role="alert" className="card p-6 text-sm text-muted">{loadError ?? 'You do not have permission to manage Islamic month content.'}</p>;
  }

  return (
    <div className="animate-rise space-y-6">
      <header className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><CalendarDays size={21} /></span>
        <div>
          <p className="eyebrow">Admin Dashboard</p>
          <h1 className="serif mt-1 text-3xl">Islamic Months</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">Prepare, review and publish verified content for each Hijri month. Religious text and references must be checked before publishing.</p>
        </div>
      </header>

      {loadError && <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{loadError}</p>}

      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label="Hijri months" className="card h-fit p-3">
          <h2 className="px-3 py-2 text-sm font-semibold">All 12 months</h2>
          <div className="grid grid-cols-2 gap-1 lg:grid-cols-1">
            {ISLAMIC_MONTHS.map((name, index) => {
              const number = index + 1;
              const record = records.find((item) => item.month_number === number);
              return (
                <button
                  key={name}
                  type="button"
                  aria-current={selectedMonth === number ? 'page' : undefined}
                  onClick={() => chooseMonth(number)}
                  className={cn(
                    'flex min-h-10 items-center justify-between gap-2 rounded-lg px-3 text-left text-sm transition hover:bg-background-2',
                    selectedMonth === number && 'bg-accent/10 font-semibold text-accent',
                  )}
                >
                  <span>{name}</span>
                  <span className={cn('text-[10px] uppercase tracking-wide text-muted', record?.publication_status === 'published' && 'text-accent')}>
                    {record?.publication_status ?? 'empty'}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <section className="card min-w-0 p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <p className="eyebrow">Month {selectedMonth} of 12</p>
              <h2 className="serif mt-1 text-2xl">{ISLAMIC_MONTHS[selectedMonth - 1]}</h2>
            </div>
            <span className={cn(
              'rounded-full px-3 py-1 text-xs font-medium',
              publicationStatus === 'published' ? 'bg-accent/10 text-accent' : 'bg-background-2 text-muted',
            )}>{publicationStatus}</span>
          </div>

          <div className="mb-5 flex flex-wrap gap-2">
            <Button type="button" variant={showPreview ? 'secondary' : 'ghost'} size="sm" onClick={() => setShowPreview((value) => !value)}>
              {showPreview ? <EyeOff size={15} /> : <Eye size={15} />}{showPreview ? 'Edit' : 'Preview'}
            </Button>
            {canEdit && <Button type="button" variant="secondary" size="sm" disabled={busy || loading} onClick={() => void saveDraft()}><Save size={15} />Save draft</Button>}
            {canPublish && publicationStatus !== 'published' && <Button type="button" size="sm" disabled={busy || loading} onClick={() => void publish()}><Send size={15} />Publish</Button>}
            {canPublish && publicationStatus === 'published' && <Button type="button" variant="secondary" size="sm" disabled={busy || loading} onClick={() => void unpublish()}><EyeOff size={15} />Unpublish</Button>}
            {canEdit && selectedRecord && <Button type="button" variant="danger" size="sm" disabled={busy || loading} onClick={() => setConfirmDelete(true)}><Trash2 size={15} />Delete</Button>}
          </div>

          {loading ? <Skeleton className="h-96" /> : showPreview ? (
            <div className="space-y-4">
              <p className="text-xs text-muted">Preview only — changes are not published until reviewed and published.</p>
              <IslamicMonthContentView content={draft} />
            </div>
          ) : !canEdit ? (
            <p className="text-sm text-muted">Your role can review existing content but cannot edit or publish it.</p>
          ) : (
            <div className="space-y-5">
              <Field label="Month name" hint="Use the standard Hijri month name.">
                {(id, aria) => <Input id={id} {...aria} value={draft.month_name} onChange={(event) => setText('month_name', event.target.value)} />}
              </Field>
              <Field label="Short introduction">
                {(id, aria) => <Textarea id={id} {...aria} rows={3} value={draft.introduction} onChange={(event) => setText('introduction', event.target.value)} />}
              </Field>
              <Field label="Significance of the month">
                {(id, aria) => <Textarea id={id} {...aria} rows={4} value={draft.significance} onChange={(event) => setText('significance', event.target.value)} />}
              </Field>
              <Field label="What to focus on this month">
                {(id, aria) => <Textarea id={id} {...aria} rows={3} value={draft.focus} onChange={(event) => setText('focus', event.target.value)} />}
              </Field>
              <Field label="Recommended good deeds and practices" hint="Avoid unsupported month-specific worship recommendations.">
                {(id, aria) => <Textarea id={id} {...aria} rows={4} value={draft.recommended_practices} onChange={(event) => setDraft((current) => ({ ...current, recommended_practices: event.target.value }))} />}
              </Field>

              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold">Quran verses</legend>
                {draft.quran_verses.map((verse, index) => (
                  <div key={index} className="space-y-3 rounded-xl border border-border p-3">
                    <Field label={`Verse ${index + 1}`}>
                      {(id, aria) => <Textarea id={id} {...aria} rows={2} value={verse.text} onChange={(event) => updateVerse(index, { text: event.target.value })} />}
                    </Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Reference">
                        {(id, aria) => <Input id={id} {...aria} value={verse.reference} onChange={(event) => updateVerse(index, { reference: event.target.value })} placeholder="Surah and ayah" />}
                      </Field>
                      <Field label="Source URL (optional)">
                        {(id, aria) => <Input id={id} {...aria} value={verse.source_url} onChange={(event) => updateVerse(index, { source_url: event.target.value })} />}
                      </Field>
                    </div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setDraft((current) => ({ ...current, quran_verses: current.quran_verses.filter((_, itemIndex) => itemIndex !== index) }))}><Trash2 size={14} />Remove verse</Button>
                  </div>
                ))}
                <Button type="button" variant="secondary" size="sm" onClick={() => setDraft((current) => ({ ...current, quran_verses: [...current.quran_verses, { text: '', reference: '', source_url: '' }] }))}><Plus size={14} />Add verse</Button>
              </fieldset>

              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold">Hadith</legend>
                {draft.hadiths.map((hadith, index) => (
                  <div key={index} className="space-y-3 rounded-xl border border-border p-3">
                    <Field label={`Hadith ${index + 1}`}>
                      {(id, aria) => <Textarea id={id} {...aria} rows={3} value={hadith.text} onChange={(event) => updateHadith(index, { text: event.target.value })} />}
                    </Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Source">
                        {(id, aria) => <Input id={id} {...aria} value={hadith.source} onChange={(event) => updateHadith(index, { source: event.target.value })} />}
                      </Field>
                      <Field label="Reference">
                        {(id, aria) => <Input id={id} {...aria} value={hadith.reference} onChange={(event) => updateHadith(index, { reference: event.target.value })} />}
                      </Field>
                      <Field label="Source URL (optional)">
                        {(id, aria) => <Input id={id} {...aria} value={hadith.source_url} onChange={(event) => updateHadith(index, { source_url: event.target.value })} />}
                      </Field>
                      <Field label="Grading">
                        {(id, aria) => <Select id={id} {...aria} value={hadith.grading} onChange={(event) => updateHadith(index, { grading: event.target.value as HadithDraft['grading'] })}>
                          <option value="">Select grading</option><option value="sahih">Sahih</option><option value="hasan">Hasan</option>
                        </Select>}
                      </Field>
                      <Field label="Grading authority">
                        {(id, aria) => <Input id={id} {...aria} value={hadith.grading_authority} onChange={(event) => updateHadith(index, { grading_authority: event.target.value })} placeholder="Scholar or reference" />}
                      </Field>
                    </div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setDraft((current) => ({ ...current, hadiths: current.hadiths.filter((_, itemIndex) => itemIndex !== index) }))}><Trash2 size={14} />Remove hadith</Button>
                  </div>
                ))}
                <Button type="button" variant="secondary" size="sm" onClick={() => setDraft((current) => ({ ...current, hadiths: [...current.hadiths, { text: '', source: '', reference: '', source_url: '', grading: '', grading_authority: '' }] }))}><Plus size={14} />Add hadith</Button>
              </fieldset>

              <Field label="Monthly Islamic reminders">
                {(id, aria) => <Textarea id={id} {...aria} rows={4} value={draft.reminders} onChange={(event) => setDraft((current) => ({ ...current, reminders: event.target.value }))} />}
              </Field>
              <Field label="Optional spiritual preparation guidance">
                {(id, aria) => <Textarea id={id} {...aria} rows={3} value={draft.preparation_guidance} onChange={(event) => setText('preparation_guidance', event.target.value)} />}
              </Field>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete month content?"
        message={`This permanently removes the saved ${ISLAMIC_MONTHS[selectedMonth - 1]} content. This cannot be undone.`}
        confirmLabel="Delete content"
        danger
        loading={busy}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void removeContent()}
      />
    </div>
  );
}
