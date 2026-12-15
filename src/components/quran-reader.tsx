'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Search } from 'lucide-react';
import { GeometricDivider, ManuscriptContentFrame } from '@/components/islamic-design';
import { Button, ErrorState, Input, Select, Spinner } from '@/components/ui';
import type { QuranChapter, QuranAyah, QuranReaderTranslation } from '@/lib/quran-types';

type Catalog = {
  chapters: QuranChapter[];
  translations: Array<QuranReaderTranslation & { id: number }>;
};
type ChapterResponse = {
  chapter: Pick<QuranChapter, 'id' | 'nameArabic' | 'nameEnglish' | 'transliteration' | 'versesCount'>;
  translation: QuranReaderTranslation & { id: number };
  verses: QuranAyah[];
};
type LastRead = { chapterId: number; ayah: number; language: 'en' | 'ur' | 'hi' };

const LAST_READ_KEY = 'momin-quran-last-read-v1';
const LANGUAGE_LABELS: Record<LastRead['language'], string> = { en: 'English', ur: 'اردو', hi: 'हिन्दी' };

function isLastRead(value: unknown): value is LastRead {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return Number.isInteger(record.chapterId) && Number(record.chapterId) >= 1 && Number(record.chapterId) <= 114
    && Number.isInteger(record.ayah) && Number(record.ayah) >= 1
    && (record.language === 'en' || record.language === 'ur' || record.language === 'hi');
}

async function responseError(response: Response) {
  const result = await response.json().catch(() => null) as { error?: string } | null;
  return result?.error || 'Quran content could not be loaded. Please try again.';
}

export function QuranReader() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [chapterId, setChapterId] = useState<number | null>(null);
  const [language, setLanguage] = useState<LastRead['language']>('en');
  const [chapterData, setChapterData] = useState<ChapterResponse | null>(null);
  const [chapterSearch, setChapterSearch] = useState('');
  const [activeAyah, setActiveAyah] = useState(1);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [chapterLoading, setChapterLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [catalogReloadCount, setCatalogReloadCount] = useState(0);
  const [chapterReloadCount, setChapterReloadCount] = useState(0);
  const restoreAyahRef = useRef(1);
  const activePositionRef = useRef<LastRead | null>(null);

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      try {
        const response = await fetch('/api/quran/chapters', { cache: 'no-store' });
        if (!response.ok) throw new Error(await responseError(response));
        const result = await response.json() as Catalog;
        if (result.chapters.length !== 114 || !result.chapters.some((chapter) => chapter.id === 1)
          || !result.chapters.some((chapter) => chapter.id === 114)) {
          throw new Error('The complete 114-Surah catalog is not available. Check the production Quran Foundation credentials.');
        }
        let saved: LastRead | null = null;
        try {
          const parsed: unknown = JSON.parse(window.localStorage.getItem(LAST_READ_KEY) ?? 'null');
          if (isLastRead(parsed)) saved = parsed;
        } catch (storageError) {
          console.warn('[quran-last-read]', storageError);
        }
        if (!active) return;
        setCatalog(result);
        const selectedLanguage = saved && result.translations.some((item) => item.language === LANGUAGE_LABELS[saved!.language])
          ? saved.language
          : 'en';
        const selectedChapter = saved && result.chapters.some((chapter) => chapter.id === saved!.chapterId)
          ? saved.chapterId
          : 1;
        restoreAyahRef.current = saved?.chapterId === selectedChapter ? saved.ayah : 1;
        activePositionRef.current = { chapterId: selectedChapter, ayah: restoreAyahRef.current, language: selectedLanguage };
        setActiveAyah(restoreAyahRef.current);
        setLanguage(selectedLanguage);
        setChapterId(selectedChapter);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Quran content could not be loaded.');
      } finally {
        if (active) setCatalogLoading(false);
      }
    };
    void loadCatalog();
    return () => { active = false; };
  }, [catalogReloadCount]);

  useEffect(() => {
    if (!chapterId || !catalog) return;
    let active = true;
    const loadChapter = async () => {
      setChapterLoading(true);
      setError(null);
      setChapterData(null);
      try {
        const response = await fetch(`/api/quran/chapters/${chapterId}?language=${language}`, { cache: 'no-store' });
        if (!response.ok) throw new Error(await responseError(response));
        const result = await response.json() as ChapterResponse;
        const expected = catalog.chapters.find((chapter) => chapter.id === chapterId);
        if (!expected || result.chapter.id !== chapterId || result.verses.length !== expected.versesCount) {
          throw new Error(`Surah ${chapterId} was not returned as complete Quran Foundation content.`);
        }
        if (active) {
          setChapterData(result);
          const ayahToRestore = Math.min(restoreAyahRef.current, result.verses.length);
          restoreAyahRef.current = ayahToRestore;
          setActiveAyah(ayahToRestore);
          activePositionRef.current = { chapterId, ayah: ayahToRestore, language };
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'This Surah could not be loaded.');
      } finally {
        if (active) setChapterLoading(false);
      }
    };
    void loadChapter();
    return () => { active = false; };
  }, [chapterId, language, catalog, chapterReloadCount]);

  useEffect(() => {
    if (!chapterData || !chapterId) return;
    const target = document.getElementById(`quran-ayah-${chapterId}-${restoreAyahRef.current}`);
    target?.scrollIntoView({ block: 'start' });
  }, [chapterData, chapterId]);

  useEffect(() => {
    if (!chapterData || !chapterId || typeof IntersectionObserver === 'undefined') return;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-quran-ayah]'));
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      const verseNumber = Number(visible?.target.getAttribute('data-ayah-number'));
      if (!Number.isInteger(verseNumber) || verseNumber < 1) return;
      setActiveAyah(verseNumber);
      const position: LastRead = { chapterId, ayah: verseNumber, language };
      activePositionRef.current = position;
      try {
        window.localStorage.setItem(LAST_READ_KEY, JSON.stringify(position));
      } catch (storageError) {
        console.warn('[quran-last-read]', storageError);
      }
    }, { rootMargin: '-20% 0px -65% 0px', threshold: 0 });
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [chapterData, chapterId, language]);

  const filteredChapters = useMemo(() => {
    const chapters = catalog?.chapters ?? [];
    const query = chapterSearch.trim().toLocaleLowerCase();
    if (!query) return chapters;
    return chapters.filter((chapter) =>
      `${chapter.id} ${chapter.nameEnglish} ${chapter.transliteration} ${chapter.nameArabic}`.toLocaleLowerCase().includes(query));
  }, [catalog, chapterSearch]);

  const changeChapter = (nextId: number) => {
    restoreAyahRef.current = 1;
    setActiveAyah(1);
    setChapterId(nextId);
    const position: LastRead = { chapterId: nextId, ayah: 1, language };
    activePositionRef.current = position;
    try {
      window.localStorage.setItem(LAST_READ_KEY, JSON.stringify(position));
    } catch (storageError) {
      console.warn('[quran-last-read]', storageError);
    }
  };

  const changeLanguage = (nextLanguage: LastRead['language']) => {
    const currentAyah = activePositionRef.current?.ayah ?? activeAyah;
    restoreAyahRef.current = currentAyah;
    setLanguage(nextLanguage);
    if (chapterId) {
      const position: LastRead = { chapterId, ayah: currentAyah, language: nextLanguage };
      activePositionRef.current = position;
      try {
        window.localStorage.setItem(LAST_READ_KEY, JSON.stringify(position));
      } catch (storageError) {
        console.warn('[quran-last-read]', storageError);
      }
    }
  };

  const currentChapterIndex = catalog?.chapters.findIndex((chapter) => chapter.id === chapterId) ?? -1;
  const selectedChapter = currentChapterIndex >= 0 ? catalog?.chapters[currentChapterIndex] : undefined;
  const currentTranslation = catalog?.translations.find((item) => item.language === LANGUAGE_LABELS[language]);

  if (catalogLoading) {
    return <div role="status" className="flex items-center justify-center gap-3 rounded-2xl border border-accent/20 bg-surface px-6 py-16 text-sm text-muted"><Spinner />Preparing Quran reader…</div>;
  }

  return (
    <div className="animate-rise space-y-6" translate="no">
      <header className="relative overflow-hidden rounded-3xl border border-accent/25 bg-surface p-6 sm:p-9">
        <div aria-hidden className="islamic-pattern pointer-events-none absolute inset-y-0 right-0 w-1/3 opacity-[0.1]" />
        <div className="relative max-w-3xl">
          <p className="eyebrow">MOMIN · Quran reader</p>
          <h1 className="serif mt-2 text-4xl sm:text-5xl">The Holy Quran</h1>
          <p className="mt-3 text-sm leading-7 text-muted">Read the complete Quran, ayah by ayah, with the original Uthmani Arabic text and a translation of your choice.</p>
          <GeometricDivider className="mt-5 justify-start" />
        </div>
      </header>

      <section aria-label="Quran reader controls" className="grid gap-3 rounded-2xl border border-line/15 bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_minmax(220px,0.65fr)] sm:p-5">
        <label className="space-y-1.5">
          <span className="eyebrow">Search and select a Surah</span>
          <span className="relative block">
            <Search aria-hidden className="absolute left-3 top-3 h-4 w-4 text-muted" />
            <Input className="pl-9" type="search" value={chapterSearch} onChange={(event) => setChapterSearch(event.target.value)} placeholder="Search Surah name or number" aria-label="Search Surah name or number" />
          </span>
          <Select aria-label="Select Surah" value={chapterId ?? ''} disabled={!catalog} onChange={(event) => changeChapter(Number(event.target.value))}>
            {filteredChapters.map((chapter) => (
              <option key={chapter.id} value={chapter.id}>{chapter.id}. {chapter.nameEnglish} · {chapter.transliteration}</option>
            ))}
            {filteredChapters.length === 0 && <option value="" disabled>No Surahs match this search</option>}
          </Select>
        </label>
        <label className="space-y-1.5">
          <span className="eyebrow">Translation language</span>
          <Select aria-label="Translation language" value={language} onChange={(event) => changeLanguage(event.target.value as LastRead['language'])}>
            {catalog?.translations.map((translation) => {
              const locale = Object.entries(LANGUAGE_LABELS).find(([, label]) => label === translation.language)?.[0] as LastRead['language'];
              return <option key={translation.id} value={locale}>{translation.language} · {translation.author}</option>;
            })}
          </Select>
          <p className="text-xs text-muted">Only the translation changes; the Arabic Quran text is displayed as provided.</p>
        </label>
      </section>

      {error && <ErrorState message={error} onRetry={() => {
        setError(null);
        if (catalog) setChapterReloadCount((count) => count + 1);
        else setCatalogReloadCount((count) => count + 1);
      }} />}

      <main id="quran-reading">
        {selectedChapter && (
          <ManuscriptContentFrame className="bg-surface p-5 sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="eyebrow">Surah {selectedChapter.id} · {selectedChapter.versesCount} Ayahs</p>
                <h2 className="serif mt-2 text-3xl sm:text-4xl">{selectedChapter.nameEnglish}</h2>
                <p className="mt-1 text-sm text-muted">{selectedChapter.transliteration}</p>
              </div>
              <p lang="ar" dir="rtl" translate="no" className="arabic-text notranslate text-3xl text-accent-strong sm:text-4xl">{selectedChapter.nameArabic}</p>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line/10 pt-4">
              <Button size="sm" disabled={currentChapterIndex <= 0} onClick={() => changeChapter(catalog!.chapters[currentChapterIndex - 1].id)}><ArrowLeft className="h-4 w-4" />Previous Surah</Button>
              <p className="text-xs text-muted">Last read: Surah {chapterId}, Ayah {activeAyah}</p>
              <Button size="sm" disabled={!catalog || currentChapterIndex >= catalog.chapters.length - 1} onClick={() => changeChapter(catalog!.chapters[currentChapterIndex + 1].id)}>Next Surah<ArrowRight className="h-4 w-4" /></Button>
            </div>
          </ManuscriptContentFrame>
        )}

        {chapterLoading && <div role="status" className="mt-5 flex items-center justify-center gap-3 rounded-2xl border border-line/15 bg-surface p-10 text-sm text-muted"><Spinner />Loading Surah and translation…</div>}
        {!chapterLoading && chapterData && !error && (
          <section aria-label={`Surah ${chapterData.chapter.id} Ayahs`} className="mt-5 space-y-3">
            {chapterData.verses.map((ayah) => (
              <article
                id={`quran-ayah-${chapterData.chapter.id}-${ayah.verseNumber}`}
                key={ayah.verseKey}
                data-quran-ayah
                data-ayah-number={ayah.verseNumber}
                aria-label={`Ayah ${ayah.verseNumber}`}
                className="scroll-mt-5 rounded-2xl border border-line/15 bg-surface p-4 sm:p-6"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex h-9 min-w-9 items-center justify-center rounded-full border border-accent/35 px-2 text-xs font-semibold text-accent-strong">{ayah.verseNumber}</span>
                  <span className="eyebrow">{ayah.verseKey}</span>
                </div>
                <p dir="rtl" lang="ar" translate="no" className="arabic-text notranslate mt-5 text-right text-[1.85rem] leading-[2.25] sm:text-4xl sm:leading-[2.2]">{ayah.textUthmani}</p>
                <div className="mt-5 border-t border-line/10 pt-4">
                  <p className="eyebrow">{chapterData.translation.language} translation</p>
                  <p lang={language} dir={language === 'ur' ? 'rtl' : 'ltr'} className="mt-2 text-sm leading-7 text-fg/90 sm:text-base" dangerouslySetInnerHTML={{ __html: ayah.translation }} />
                </div>
              </article>
            ))}
          </section>
        )}

        {chapterData && !chapterLoading && (
          <nav aria-label="Surah navigation" className="mt-5 flex justify-between gap-3">
            <Button disabled={currentChapterIndex <= 0} onClick={() => changeChapter(catalog!.chapters[currentChapterIndex - 1].id)}><ArrowLeft className="h-4 w-4" />Previous Surah</Button>
            <Button disabled={!catalog || currentChapterIndex >= catalog.chapters.length - 1} onClick={() => changeChapter(catalog!.chapters[currentChapterIndex + 1].id)}>Next Surah<ArrowRight className="h-4 w-4" /></Button>
          </nav>
        )}
      </main>

      <footer className="rounded-2xl border border-accent/20 bg-surface/70 p-4 text-xs leading-6 text-muted sm:p-5">
        <p className="flex items-center gap-2 font-medium text-fg/90"><BookOpen aria-hidden className="h-4 w-4 text-accent-strong" />Quran content and Arabic text provided by Quran Foundation.</p>
        {currentTranslation && <p className="mt-1">{currentTranslation.language} translation: {currentTranslation.author}. Translation rights remain with their respective rights holders.</p>}
        <p className="mt-1">Arabic text is rendered unaltered. Translations are shown separately and should not be treated as the original Arabic text.</p>
      </footer>
    </div>
  );
}
