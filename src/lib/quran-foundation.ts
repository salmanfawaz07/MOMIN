import 'server-only';
import { unstable_cache } from 'next/cache';
import { createServerClient } from '@quranjs/api/server';
import type { ContentSyncMutation, ContentSyncResourceGroup, TranslationResource } from '@quranjs/api';
import sanitizeHtml from 'sanitize-html';
import { createAdminClient } from '@/lib/supabase/admin';
import { chooseQuranTranslations, isCompleteQuranAyahSet, isCompleteQuranChapterCatalog, type QuranAyah, type QuranChapter, type QuranLocale, type QuranReaderTranslation } from '@/lib/quran-types';

const SYNC_INTERVAL_MS = 6 * 24 * 60 * 60 * 1000;
const CACHE_BATCH_SIZE = 500;

export class QuranConfigurationError extends Error {}

let serverClient: ReturnType<typeof createServerClient> | undefined;
let syncInFlight: Promise<void> | undefined;

function getQuranClient() {
  const clientId = process.env.QF_CLIENT_ID?.trim();
  const clientSecret = process.env.QF_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new QuranConfigurationError('Quran reading is not configured. Add QF_CLIENT_ID and QF_CLIENT_SECRET to the server environment.');
  }
  serverClient ??= createServerClient({ clientId, clientSecret, contentScopeMode: 'granular' });
  return serverClient;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function cacheRecord(resourceGroup: ContentSyncResourceGroup, resourceId: number, record: Record<string, unknown>) {
  const recordType = resourceGroup === 'quran_core'
    ? record.recordType
    : 'translation';
  const recordId = record.id;
  if (typeof recordType !== 'string' || (typeof recordId !== 'number' && typeof recordId !== 'string')) return null;
  if (resourceGroup === 'quran_core' && recordType !== 'chapter' && recordType !== 'verse') return null;
  return {
    resource_group: resourceGroup,
    resource_id: resourceId,
    record_type: recordType,
    record_key: String(recordId),
    data: record,
  };
}

function throwDatabaseError(context: string, error: unknown): never {
  console.error(`[quran-cache:${context}]`, error);
  throw new QuranConfigurationError('The Quran content cache is unavailable. Apply the MOMIN Quran cache migration and verify SUPABASE_SERVICE_ROLE_KEY.');
}

async function writeCacheRecords(records: Array<{
  resource_group: ContentSyncResourceGroup;
  resource_id: number;
  record_type: string;
  record_key: string;
  data: Record<string, unknown>;
}>) {
  const admin = createAdminClient();
  for (let index = 0; index < records.length; index += CACHE_BATCH_SIZE) {
    const batch = records.slice(index, index + CACHE_BATCH_SIZE);
    const { error } = await admin.from('quran_content_cache').upsert(batch, {
      onConflict: 'resource_group,resource_id,record_type,record_key',
    });
    if (error) throwDatabaseError('write', error);
  }
}

async function replaceResource(resourceGroup: ContentSyncResourceGroup, resourceId: number) {
  const api = getQuranClient();
  const admin = createAdminClient();
  const snapshot = await api.content.v4.resources.findSnapshot(resourceGroup, resourceId);
  const rows = snapshot.records
    .map((record) => cacheRecord(resourceGroup, resourceId, record))
    .filter((row): row is NonNullable<typeof row> => row !== null);
  const { error: deleteError } = await admin.from('quran_content_cache')
    .delete().eq('resource_group', resourceGroup).eq('resource_id', resourceId);
  if (deleteError) throwDatabaseError('replace', deleteError);
  await writeCacheRecords(rows);
}

async function applyMutation(mutation: ContentSyncMutation) {
  const admin = createAdminClient();
  if (mutation.type === 'RESOURCE_CREATE' || mutation.type === 'RESOURCE_INVALIDATE') {
    await replaceResource(mutation.resourceGroup, mutation.resourceId);
    return;
  }
  if (mutation.type === 'RESOURCE_DELETE') {
    const { error } = await admin.from('quran_content_cache').delete()
      .eq('resource_group', mutation.resourceGroup).eq('resource_id', mutation.resourceId);
    if (error) throwDatabaseError('resource-delete', error);
    return;
  }
  if (mutation.type === 'RESOURCE_UPDATE') return;

  if (mutation.resourceGroup === 'quran_core' && mutation.recordType !== 'chapter' && mutation.recordType !== 'verse') return;
  if (!mutation.recordType || !mutation.recordKey) {
    throw new Error('Quran Foundation returned a content change without its record identity.');
  }
  if (mutation.type === 'ROW_DELETE') {
    const { error } = await admin.from('quran_content_cache').delete()
      .eq('resource_group', mutation.resourceGroup)
      .eq('resource_id', mutation.resourceId)
      .eq('record_type', mutation.recordType)
      .eq('record_key', mutation.recordKey);
    if (error) throwDatabaseError('row-delete', error);
    return;
  }
  const data = asRecord(mutation.data);
  if (!data) throw new Error('Quran Foundation returned a content update without its record data.');
  const row = cacheRecord(mutation.resourceGroup, mutation.resourceId, data);
  if (!row) return;
  const { error } = await admin.from('quran_content_cache').upsert(row, {
    onConflict: 'resource_group,resource_id,record_type,record_key',
  });
  if (error) throwDatabaseError('row-upsert', error);
}

async function readSyncState(resourceFilter: string) {
  const { data, error } = await createAdminClient().from('quran_content_sync_state')
    .select('sync_token,synced_at').eq('resource_filter', resourceFilter).maybeSingle();
  if (error) throwDatabaseError('state-read', error);
  return data as { sync_token: string; synced_at: string } | null;
}

async function syncResourceFilter(resourceFilter: string) {
  const api = getQuranClient();
  const admin = createAdminClient();
  const state = await readSyncState(resourceFilter);
  if (state && Date.now() - new Date(state.synced_at).getTime() < SYNC_INTERVAL_MS) return;

  let response = await api.content.v4.resources.sync({
    resources: resourceFilter,
    perPage: 100,
    ...(state ? { syncToken: state.sync_token } : { bootstrap: true }),
  });
  let syncToken: string | null = null;
  while (true) {
    for (const mutation of response.sync.mutations) await applyMutation(mutation);
    if (!response.sync.hasMore) {
      syncToken = response.sync.nextSyncToken;
      break;
    }
    if (!response.sync.nextPageUrl) throw new Error('Quran Foundation omitted the next page for a paginated content sync.');
    const cursor = new URL(response.sync.nextPageUrl, 'https://apis.quran.foundation/content')
      .searchParams.get('cursor');
    if (!cursor) throw new Error('Quran Foundation returned an invalid content sync cursor.');
    response = await api.content.v4.resources.sync({ resources: resourceFilter, cursor, perPage: 100 });
  }
  if (!syncToken) throw new Error('Quran Foundation completed a content sync without returning a sync token.');

  const { error } = await admin.from('quran_content_sync_state').upsert({
    resource_filter: resourceFilter,
    sync_token: syncToken,
    synced_at: new Date().toISOString(),
  }, { onConflict: 'resource_filter' });
  if (error) throwDatabaseError('state-write', error);
}

async function ensureContentSynced(resourceFilter: string) {
  if (syncInFlight) return syncInFlight;
  syncInFlight = syncResourceFilter(resourceFilter);
  try {
    await syncInFlight;
  } finally {
    syncInFlight = undefined;
  }
}

const getProviderCatalog = unstable_cache(async () => {
  const api = getQuranClient();
  const [chapters, translationResources] = await Promise.all([
    api.content.v4.chapters.list({ language: 'en' }),
    api.content.v4.resources.translations.list({ language: 'en' }),
  ]);
  return {
    chapters,
    translations: chooseQuranTranslations(translationResources as TranslationResource[]),
  };
}, ['momin-quran-provider-catalog-v1'], { revalidate: 60 * 60 * 24 });

async function getSelectedResources() {
  const catalog = await getProviderCatalog();
  const translationFilter = catalog.translations.map((item) => item.id).sort((a, b) => a - b).join(',');
  const resourceFilter = `quran_core:1;translations:${translationFilter}`;
  await ensureContentSynced(resourceFilter);
  return { ...catalog, resourceFilter };
}

async function readCache(resourceGroup: string, resourceId: number, recordType: string, chapterId?: number) {
  let query = createAdminClient().from('quran_content_cache').select('data')
    .eq('resource_group', resourceGroup).eq('resource_id', resourceId).eq('record_type', recordType);
  if (chapterId !== undefined) {
    query = resourceGroup === 'translations'
      ? query.like('data->>verseKey', `${chapterId}:%`)
      : query.filter('data->>chapterId', 'eq', String(chapterId));
  }
  const { data, error } = await query;
  if (error) throwDatabaseError('read', error);
  return (data ?? []).map((row) => asRecord(row.data)).filter((row): row is Record<string, unknown> => row !== null);
}

export async function getQuranReaderCatalog() {
  const { chapters, translations } = await getSelectedResources();
  const coreChapters = await readCache('quran_core', 1, 'chapter');
  if (!isCompleteQuranChapterCatalog(chapters) || coreChapters.length !== 114) {
    throw new Error('The Quran Foundation chapter catalog is incomplete; the reader will not display a partial Quran.');
  }
  const coreById = new Map(coreChapters.map((chapter) => [Number(chapter.id), chapter]));
  const ordered = [...chapters].sort((a, b) => a.id - b.id);
  const result: QuranChapter[] = ordered.map((chapter) => {
    const core = coreById.get(chapter.id);
    const versesCount = Number(core?.versesCount ?? chapter.versesCount);
    if (!core || !Number.isInteger(versesCount) || versesCount < 1) {
      throw new Error(`Quran Foundation chapter metadata is incomplete for Surah ${chapter.id}.`);
    }
    return {
      id: chapter.id,
      nameArabic: String(core.nameArabic ?? chapter.nameArabic),
      nameEnglish: chapter.translatedName?.name || chapter.nameSimple,
      transliteration: chapter.nameSimple,
      versesCount,
      revelationPlace: String(core.revelationPlace ?? chapter.revelationPlace),
    };
  });
  return {
    chapters: result,
    translations: translations.map(({ id, language, author }) => ({ id, language, author })),
  };
}

export async function getQuranChapter(chapterId: number, locale: QuranLocale) {
  const { chapters, translations } = await getSelectedResources();
  const chapter = chapters.find((item) => item.id === chapterId);
  const translation = translations.find((item) => item.locale === locale);
  if (!chapter || !translation) throw new Error('The requested Surah or translation is not available.');

  const [verseRows, translationRows] = await Promise.all([
    readCache('quran_core', 1, 'verse', chapterId),
    readCache('translations', translation.id, 'translation', chapterId),
  ]);
  const verses = verseRows
    .map((row) => ({
      verseNumber: Number(row.verseNumber),
      verseKey: String(row.verseKey ?? ''),
      textUthmani: typeof row.textUthmani === 'string' ? row.textUthmani : '',
    }))
    .sort((a, b) => a.verseNumber - b.verseNumber);
  const translationByKey = new Map(translationRows
    .filter((row) => typeof row.verseKey === 'string')
    .map((row) => [String(row.verseKey), typeof row.text === 'string'
      ? sanitizeHtml(row.text, { allowedTags: ['b', 'strong', 'i', 'em', 'sup', 'sub', 'br'], allowedAttributes: {} })
      : '']));
  if (!isCompleteQuranAyahSet(verses, chapterId, chapter.versesCount) || verses.some((ayah) => !ayah.textUthmani)) {
    throw new Error(`Surah ${chapterId} is incomplete in the Quran Foundation content cache.`);
  }
  if (verses.some((ayah) => !translationByKey.get(ayah.verseKey))) {
    throw new Error(`The ${translation.language} translation is incomplete for Surah ${chapterId}.`);
  }

  return {
    chapter: {
      id: chapter.id,
      nameArabic: chapter.nameArabic,
      nameEnglish: chapter.translatedName?.name || chapter.nameSimple,
      transliteration: chapter.nameSimple,
      versesCount: chapter.versesCount,
    },
    translation: {
      id: translation.id,
      language: translation.language,
      author: translation.author,
    } satisfies QuranReaderTranslation,
    verses: verses.map((ayah) => ({
      ...ayah,
      translation: translationByKey.get(ayah.verseKey)!,
    })) satisfies QuranAyah[],
  };
}
