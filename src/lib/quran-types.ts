export type QuranLocale = 'en' | 'ur' | 'hi';

export type QuranTranslationResource = {
  id?: number;
  name?: string;
  authorName?: string;
  languageName?: string;
};

export type QuranTranslationOption = {
  id: number;
  locale: QuranLocale;
  language: string;
  author: string;
};

export type QuranChapter = {
  id: number;
  nameArabic: string;
  nameEnglish: string;
  transliteration: string;
  versesCount: number;
  revelationPlace: string;
};

export type QuranAyah = {
  verseNumber: number;
  verseKey: string;
  textUthmani: string;
  translation: string;
};

export type QuranReaderTranslation = Pick<QuranTranslationOption, 'id' | 'language' | 'author'>;

const LANGUAGE_NAMES: Record<QuranLocale, string> = {
  en: 'English',
  ur: 'Urdu',
  hi: 'Hindi',
};

const PREFERRED_IDS: Partial<Record<QuranLocale, number>> = {
  en: 131,
  ur: 97,
};

export function chooseQuranTranslations(resources: QuranTranslationResource[]): QuranTranslationOption[] {
  return (Object.keys(LANGUAGE_NAMES) as QuranLocale[]).map((locale) => {
    const candidates = resources
      .filter((resource): resource is QuranTranslationResource & { id: number } =>
        Number.isInteger(resource.id) && resource.languageName?.toLocaleLowerCase() === LANGUAGE_NAMES[locale].toLocaleLowerCase())
      .sort((a, b) => a.id - b.id);
    const resource = candidates.find((candidate) => candidate.id === PREFERRED_IDS[locale]) ?? candidates[0];
    if (!resource) {
      throw new Error(`Quran Foundation does not currently offer a ${LANGUAGE_NAMES[locale]} translation.`);
    }
    return {
      id: resource.id,
      locale,
      language: LANGUAGE_NAMES[locale],
      author: resource.authorName || resource.name || LANGUAGE_NAMES[locale],
    };
  });
}

export function isCompleteQuranChapterCatalog(chapters: Array<{ id: number }>): boolean {
  if (chapters.length !== 114) return false;
  const ids = new Set(chapters.map((chapter) => chapter.id));
  return ids.size === 114 && Array.from({ length: 114 }, (_, index) => ids.has(index + 1)).every(Boolean);
}

export function isCompleteQuranAyahSet(
  verses: Array<{ verseKey: string; verseNumber: number }>,
  chapterId: number,
  expectedCount: number,
): boolean {
  return verses.length === expectedCount
    && verses.every((verse, index) => verse.verseNumber === index + 1 && verse.verseKey === `${chapterId}:${index + 1}`);
}

export function quranProductionCredentialError(error: unknown): string | null {
  const message = error instanceof Error ? error.message : '';
  if (!/Token request failed:\s*401|invalid_client/i.test(message)) return null;
  return 'Quran Foundation rejected these credentials for production. Use the Production Client ID and Client Secret from your Backend/server app in Developer Console. Pre-live credentials only provide Surahs 1–2. Replace both QF variables together, then restart or redeploy MOMIN.';
}
