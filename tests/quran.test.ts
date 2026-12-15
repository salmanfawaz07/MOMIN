import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseQuranTranslations, isCompleteQuranAyahSet, isCompleteQuranChapterCatalog, quranProductionCredentialError } from '../src/lib/quran-types.ts';

test('Quran translation selection prefers documented English and Urdu resources and includes Hindi', () => {
  const options = chooseQuranTranslations([
    { id: 131, languageName: 'english', name: 'Clear Quran', authorName: 'Mustafa Khattab' },
    { id: 132, languageName: 'english', name: 'Other English' },
    { id: 97, languageName: 'urdu', name: 'Taqi Usmani' },
    { id: 400, languageName: 'hindi', name: 'Hindi translation' },
  ]);
  assert.deepEqual(options.map(({ id, locale }) => [id, locale]), [[131, 'en'], [97, 'ur'], [400, 'hi']]);
});

test('Quran translation selection does not silently omit an unavailable language', () => {
  assert.throws(() => chooseQuranTranslations([
    { id: 131, languageName: 'english', name: 'Clear Quran' },
    { id: 97, languageName: 'urdu', name: 'Taqi Usmani' },
  ]), /Hindi translation/);
});

test('complete Quran catalog requires all 114 chapters including the first and last', () => {
  const chapters = Array.from({ length: 114 }, (_, index) => ({ id: index + 1 }));
  assert.equal(isCompleteQuranChapterCatalog(chapters), true);
  assert.equal(isCompleteQuranChapterCatalog(chapters.slice(0, 113)), false);
  assert.equal(isCompleteQuranChapterCatalog(chapters.map((chapter) => ({ ...chapter, id: chapter.id === 114 ? 113 : chapter.id }))), false);
  assert.equal(isCompleteQuranChapterCatalog(chapters.map((chapter) => ({ ...chapter, id: chapter.id === 50 ? 49 : chapter.id }))), false);
});

test('Quran chapter content requires every Ayah key exactly once in order', () => {
  const verses = Array.from({ length: 7 }, (_, index) => ({ verseNumber: index + 1, verseKey: `1:${index + 1}` }));
  assert.equal(isCompleteQuranAyahSet(verses, 1, 7), true);
  assert.equal(isCompleteQuranAyahSet(verses.slice(0, 6), 1, 7), false);
  assert.equal(isCompleteQuranAyahSet(verses.map((verse, index) => index === 4 ? { ...verse, verseKey: '1:6' } : verse), 1, 7), false);
});

test('production OAuth failures explain that pre-live credentials cannot load the complete Quran', () => {
  assert.match(quranProductionCredentialError(new Error('Token request failed: 401')) ?? '', /Production Client ID and Client Secret/);
  assert.equal(quranProductionCredentialError(new Error('database connection failed')), null);
});
