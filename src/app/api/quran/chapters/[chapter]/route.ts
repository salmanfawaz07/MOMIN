import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getQuranChapter, QuranConfigurationError } from '@/lib/quran-foundation';
import { quranProductionCredentialError, type QuranLocale } from '@/lib/quran-types';

export const runtime = 'nodejs';
export const maxDuration = 60;

const LOCALES = new Set<QuranLocale>(['en', 'ur', 'hi']);

export async function GET(request: Request, { params }: { params: Promise<{ chapter: string }> }) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Sign in to read the Quran.' }, { status: 401 });

  const { chapter: rawChapter } = await params;
  const chapterId = Number(rawChapter);
  const locale = new URL(request.url).searchParams.get('language') ?? 'en';
  if (!Number.isInteger(chapterId) || chapterId < 1 || chapterId > 114 || !LOCALES.has(locale as QuranLocale)) {
    return NextResponse.json({ error: 'Choose a valid Surah and translation language.' }, { status: 400 });
  }

  try {
    return NextResponse.json(await getQuranChapter(chapterId, locale as QuranLocale), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    if (error instanceof QuranConfigurationError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    const credentialError = quranProductionCredentialError(error);
    if (credentialError) {
      console.error('[quran-chapter-api] Quran Foundation rejected production credentials.');
      return NextResponse.json({ error: credentialError }, { status: 503 });
    }
    console.error('[quran-chapter-api]', error);
    return NextResponse.json({ error: 'This Surah could not be loaded completely. Please try again.' }, { status: 502 });
  }
}
