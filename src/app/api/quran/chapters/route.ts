import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getQuranReaderCatalog, QuranConfigurationError } from '@/lib/quran-foundation';
import { quranProductionCredentialError } from '@/lib/quran-types';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Sign in to read the Quran.' }, { status: 401 });

  try {
    return NextResponse.json(await getQuranReaderCatalog(), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    if (error instanceof QuranConfigurationError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    const credentialError = quranProductionCredentialError(error);
    if (credentialError) {
      console.error('[quran-chapters-api] Quran Foundation rejected production credentials.');
      return NextResponse.json({ error: credentialError }, { status: 503 });
    }
    console.error('[quran-chapters-api]', error);
    return NextResponse.json({ error: 'Quran content could not be loaded. Please try again.' }, { status: 502 });
  }
}
