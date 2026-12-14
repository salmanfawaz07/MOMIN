'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bookmark, Search } from 'lucide-react';
import { setDeenBookmark } from '@/app/actions';
import { DhikrTasbihExperience, type DhikrLibraryItem } from '@/components/dhikr-tasbih-experience';
import { GeometricDivider, ManuscriptContentFrame } from '@/components/islamic-design';
import { Button, EmptyState, Input, useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

type ContentType = 'dhikr' | 'dua';
type DeenLibraryMode = 'library' | 'tasbih';
type Entry = {
  id: string;
  slug: string;
  category_id: string | null;
  recommended_repetitions: number | null;
  counter_enabled: boolean;
  timing: string;
  recommended_time: string;
  virtue_description: string;
  virtue_reference: string;
};
type Translation = {
  entry_id: string;
  locale: string;
  title: string;
  short_description: string;
  arabic_text: string;
  transliteration: string;
  translation: string;
  explanation: string;
  context: string;
  usage_notes: string;
};
type Category = { id: string; slug: string; display_order: number; name: string; description: string };
type Source = {
  entry_id: string;
  source_type: string;
  source_name: string;
  source_work: string;
  chapter: string;
  narrator: string;
  surah_name: string;
  surah_number: number | null;
  ayah_number: number | null;
  reference_text: string;
  source_url: string | null;
  author: string;
};
type Grade = { entry_id: string; grade: string; scholar_name: string; opinion: string };
type Audio = {
  entry_id: string;
  audio_url: string | null;
  storage_bucket: string | null;
  storage_path: string | null;
  reciter: string;
  locale: string;
  position: number;
};
type LibraryItem = {
  entry: Entry;
  translation: Translation;
  category: Category | undefined;
  source: Source | undefined;
  grade: Grade | undefined;
  audio: { url: string; reciter: string } | undefined;
};

function referenceLabel(source: Source | undefined) {
  if (!source) return null;
  if (source.source_type === 'quran') {
    const surah = source.surah_name || source.source_name;
    return [surah, source.surah_number && source.ayah_number
      ? `${source.surah_number}:${source.ayah_number}`
      : source.reference_text].filter(Boolean).join(' · ');
  }
  return [source.source_name, source.source_work, source.chapter, source.reference_text]
    .filter(Boolean).join(' · ');
}

export function DeenLibrary({
  contentType,
  mode = 'library',
  initialDhikrId = null,
}: {
  contentType: ContentType;
  mode?: DeenLibraryMode;
  initialDhikrId?: string | null;
}) {
  const toast = useToast();
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const sb = createClient();
    const [
      entriesResult,
      translationsResult,
      categoriesResult,
      categoryTranslationsResult,
      sourcesResult,
      gradesResult,
      audioResult,
      bookmarksResult,
    ] = await Promise.all([
      sb.from('deen_entries').select('id,slug,category_id,recommended_repetitions,counter_enabled,timing,recommended_time,virtue_description,virtue_reference')
        .eq('content_type', contentType).order('created_at', { ascending: false }),
      sb.from('deen_entry_translations').select('entry_id,locale,title,short_description,arabic_text,transliteration,translation,explanation,context,usage_notes').eq('locale', 'en'),
      sb.from('deen_categories').select('id,slug,display_order').eq('content_type', contentType).is('deleted_at', null).order('display_order'),
      sb.from('deen_category_translations').select('category_id,name,description').eq('locale', 'en'),
      sb.from('deen_source_references').select('entry_id,source_type,source_name,source_work,chapter,narrator,surah_name,surah_number,ayah_number,reference_text,source_url,author'),
      sb.from('deen_grading_opinions').select('entry_id,grade,scholar_name,opinion'),
      sb.from('deen_audio_assets').select('entry_id,audio_url,storage_bucket,storage_path,reciter,locale,position').eq('locale', 'en').order('position'),
      sb.from('deen_entry_bookmarks').select('entry_id'),
    ]);
    const error = entriesResult.error || translationsResult.error || categoriesResult.error
      || categoryTranslationsResult.error || sourcesResult.error || gradesResult.error
      || audioResult.error || bookmarksResult.error;
    if (error) {
      console.error('[deen-library-load]', error);
      toast('error', 'Could not load this Deen library.');
      setLoading(false);
      return;
    }

    const categoryNames = new Map((categoryTranslationsResult.data ?? []).map((row) => [row.category_id, row]));
    const categoryRows: Category[] = (categoriesResult.data ?? []).map((row) => ({
      ...row,
      ...(categoryNames.get(row.id) ?? { name: row.slug, description: '' }),
    })) as Category[];
    const translations = new Map<string, Translation>(
      ((translationsResult.data ?? []) as Translation[]).map((row) => [row.entry_id, row]),
    );
    const categoryMap = new Map(categoryRows.map((row) => [row.id, row]));
    const sources = new Map<string, Source>(
      ((sourcesResult.data ?? []) as Source[]).map((row) => [row.entry_id, row]),
    );
    const grades = new Map<string, Grade>(
      ((gradesResult.data ?? []) as Grade[]).map((row) => [row.entry_id, row]),
    );
    const audioRows = (audioResult.data ?? []) as Audio[];
    const visibleEntries = (entriesResult.data ?? []) as Entry[];
    let audioFailures = 0;
    const signedAudio = await Promise.all(audioRows.map(async (row) => {
      if (row.audio_url) return [row.entry_id, { url: row.audio_url, reciter: row.reciter }] as const;
      if (!row.storage_bucket || !row.storage_path) {
        audioFailures += 1;
        return null;
      }
      const { data, error: signedError } = await sb.storage.from(row.storage_bucket).createSignedUrl(row.storage_path, 3600);
      if (signedError) {
        console.error('[deen-audio-url]', signedError);
        audioFailures += 1;
        return null;
      }
      return [row.entry_id, { url: data.signedUrl, reciter: row.reciter }] as const;
    }));
    if (audioFailures > 0) toast('error', 'Some audio recitations could not be opened. The text entries are still available.');
    const audioMap = new Map(signedAudio.filter((row): row is NonNullable<typeof row> => row !== null));
    const nextItems = visibleEntries.flatMap((entry) => {
      const translation = translations.get(entry.id);
      if (!translation) return [];
      return [{
        entry,
        translation,
        category: entry.category_id ? categoryMap.get(entry.category_id) : undefined,
        source: sources.get(entry.id),
        grade: grades.get(entry.id),
        audio: audioMap.get(entry.id),
      }];
    });
    setItems(nextItems);
    setCategories(categoryRows);
    setBookmarks(new Set((bookmarksResult.data ?? []).map((row) => row.entry_id)));
    setLoading(false);
  };

  useEffect(() => { void load(); }, [contentType]);

  const filtered = useMemo(() => items.filter((item) => {
    if (categoryId && item.entry.category_id !== categoryId) return false;
    if (savedOnly && !bookmarks.has(item.entry.id)) return false;
    const text = [
      item.translation.title, item.translation.short_description, item.translation.translation,
      item.translation.arabic_text, item.category?.name, item.source?.source_name,
      item.source?.source_work, item.source?.reference_text,
    ].filter(Boolean).join(' ').toLocaleLowerCase();
    return !query.trim() || text.includes(query.trim().toLocaleLowerCase());
  }), [items, categoryId, savedOnly, bookmarks, query]);

  const toggleBookmark = async (id: string) => {
    const next = !bookmarks.has(id);
    const result = await setDeenBookmark(id, next);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    setBookmarks((current) => {
      const updated = new Set(current);
      if (next) updated.add(id);
      else updated.delete(id);
      return updated;
    });
  };

  const pageHeader = (
    <header className="relative overflow-hidden rounded-3xl border border-accent/25 bg-surface p-6 sm:p-9">
      <div aria-hidden className="islamic-pattern pointer-events-none absolute inset-y-0 right-0 w-1/3 opacity-[0.1]" />
      <div className="relative max-w-3xl">
        <Link href="/deen" className="eyebrow underline underline-offset-4">Deen library</Link>
        <h1 className="serif mt-3 text-4xl sm:text-5xl">{contentType === 'dhikr' ? 'Dhikr' : 'Dua'}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-muted">
          {contentType === 'dhikr'
            ? 'Read remembrance with its Arabic, meaning, practice notes and source. Your Tasbih progress is saved for each Dhikr.'
            : 'Explore supplications with Arabic text, clear translations and traceable source references.'}
        </p>
        <GeometricDivider className="mt-6 justify-start" />
      </div>
    </header>
  );

  if (contentType === 'dhikr') {
    const dhikrItems: DhikrLibraryItem[] = items.map((item) => ({
      id: item.entry.id,
      title: item.translation.title,
      shortDescription: item.translation.short_description,
      arabicText: item.translation.arabic_text,
      transliteration: item.translation.transliteration || null,
      translation: item.translation.translation,
      repetitionCount: item.entry.recommended_repetitions,
      timing: item.entry.timing || item.category?.name || '',
      categorySlug: item.category?.slug ?? '',
      categoryName: item.category?.name ?? '',
      instructions: [item.translation.short_description, item.translation.explanation, item.translation.usage_notes].filter(Boolean).join('\n\n') || null,
      reference: referenceLabel(item.source) ?? item.source?.reference_text ?? null,
      sourceUrl: item.source?.source_url ?? null,
      grading: item.grade ? [item.grade.grade, item.grade.scholar_name, item.grade.opinion].filter(Boolean).join(' — ') : null,
      virtue: item.entry.virtue_description || null,
      virtueReference: item.entry.virtue_reference || null,
      audioUrl: item.audio?.url ?? null,
      reciter: item.audio?.reciter ?? null,
    }));

    const experience = (
      <DhikrTasbihExperience
        items={dhikrItems}
        bookmarks={bookmarks}
        loading={loading}
        onToggleBookmark={(id) => { void toggleBookmark(id); }}
        fullScreen={mode === 'tasbih'}
        initialDhikrId={initialDhikrId}
      />
    );
    if (mode === 'tasbih') return experience;
    return <div className="animate-rise space-y-7">{pageHeader}{experience}</div>;
  }

  return (
    <div className="animate-rise space-y-7">
      {pageHeader}

      <section aria-label="Filter library" className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setCategoryId(null)} className={`rounded-full border px-3 py-2 text-sm ${categoryId === null ? 'border-accent-strong/50 bg-accent-strong/10 text-accent-strong' : 'border-line/15 text-muted hover:text-fg'}`}>All categories</button>
          {categories.map((category) => (
            <button key={category.id} type="button" onClick={() => setCategoryId(categoryId === category.id ? null : category.id)} className={`rounded-full border px-3 py-2 text-sm ${categoryId === category.id ? 'border-accent-strong/50 bg-accent-strong/10 text-accent-strong' : 'border-line/15 text-muted hover:text-fg'}`}>
              {category.name}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden className="absolute left-3 top-3 h-4 w-4 text-muted" />
            <Input className="pl-9" aria-label="Search Dua" placeholder="Search title, Arabic, translation or source" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          <Button aria-pressed={savedOnly} onClick={() => setSavedOnly((value) => !value)}>
            <Bookmark className={`h-4 w-4 ${savedOnly ? 'fill-current' : ''}`} />{savedOnly ? 'Saved only' : 'Show saved'}
          </Button>
        </div>
      </section>

      <section aria-live="polite" className="space-y-4">
        <div className="flex items-center justify-between"><h2 className="eyebrow">{categories.find((category) => category.id === categoryId)?.name ?? 'Reviewed entries'}</h2><span className="text-xs text-muted">{filtered.length} entries</span></div>
        {loading ? <p className="text-sm text-muted">Loading the library…</p> : filtered.length === 0
          ? <EmptyState title={savedOnly ? 'No saved entries here' : 'No entries match this selection'}>Published and reviewed content will appear here with its source details.</EmptyState>
          : <ul className="space-y-3">
            {filtered.map((item) => {
              const reference = referenceLabel(item.source);
              const cardTitle = item.translation.title;
              return (
                <li key={item.entry.id} className="min-w-0">
                  <ManuscriptContentFrame className="bg-surface p-4 sm:p-5">
                    <div className="flex items-start gap-3">
                      <details className="min-w-0 flex-1">
                        <summary className="cursor-pointer list-none rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-strong">
                          <p className="eyebrow">{item.category?.name ?? 'Dua'}{item.entry.recommended_time ? ` · ${item.entry.recommended_time}` : ''}</p>
                          <h2 className="serif mt-1 text-xl sm:text-2xl">{cardTitle}</h2>
                          {item.translation.short_description && <p className="mt-1 text-sm leading-6 text-muted">{item.translation.short_description}</p>}
                          <span className="mt-2 inline-block text-xs font-medium text-accent-strong">Show details</span>
                        </summary>
                        <div className="mt-5 border-t border-line/10 pt-5">
                          <div className="rounded-xl border border-accent/20 bg-elevated p-5">
                            <p className="eyebrow">Arabic</p>
                            <p dir="rtl" lang="ar" className="arabic-text mt-3 text-right text-3xl leading-[2.1]">{item.translation.arabic_text}</p>
                          </div>
                          {item.translation.transliteration && <section className="mt-5"><h3 className="eyebrow">Transliteration</h3><p className="mt-2 text-sm leading-7">{item.translation.transliteration}</p></section>}
                          <section className="mt-5"><h3 className="eyebrow">Translation</h3><p className="mt-2 text-sm leading-7 text-muted">{item.translation.translation}</p></section>
                          {(item.translation.context || item.translation.explanation || item.translation.usage_notes) && (
                            <section className="mt-5 space-y-3 border-t border-line/10 pt-4 text-sm leading-6 text-muted">
                              <h3 className="eyebrow">Context and practice notes</h3>
                              {[item.translation.context, item.translation.explanation, item.translation.usage_notes].filter(Boolean).map((text, index) => <p key={`${index}-${text}`}>{text}</p>)}
                            </section>
                          )}
                          {item.entry.virtue_description && <p className="mt-4 text-sm leading-6">{item.entry.virtue_description}{item.entry.virtue_reference ? ` (${item.entry.virtue_reference})` : ''}</p>}
                          {(reference || item.grade || item.source?.source_url) && (
                            <footer className="mt-5 flex flex-wrap items-start justify-between gap-3 border-t border-line/10 pt-4 text-xs text-muted">
                              <div><p>{reference ?? 'Source details'}</p>{item.grade && <p className="mt-1">Grading: {item.grade.grade} — {item.grade.scholar_name}{item.grade.opinion ? ` · ${item.grade.opinion}` : ''}</p>}</div>
                              {item.source?.source_url && <a className="text-accent-strong underline underline-offset-2" href={item.source.source_url} target="_blank" rel="noreferrer">Check source</a>}
                            </footer>
                          )}
                          {item.audio && <div className="mt-4 border-t border-line/10 pt-4"><audio className="w-full" controls preload="none" src={item.audio.url} aria-label={`Audio recitation of ${cardTitle}`} />{item.audio.reciter && <p className="mt-2 text-xs text-muted">Reciter: {item.audio.reciter}</p>}</div>}
                        </div>
                      </details>
                      <Button size="sm" aria-label={`${bookmarks.has(item.entry.id) ? 'Remove' : 'Save'} ${cardTitle}`} onClick={() => void toggleBookmark(item.entry.id)}><Bookmark className={`h-4 w-4 ${bookmarks.has(item.entry.id) ? 'fill-current' : ''}`} /></Button>
                    </div>
                  </ManuscriptContentFrame>
                </li>
              );
            })}
          </ul>}
      </section>
      <p className="max-w-3xl text-xs leading-5 text-muted">Translations are presented separately from the Arabic text. Confirm religious questions with qualified scholars and check each cited source.</p>
    </div>
  );
}
