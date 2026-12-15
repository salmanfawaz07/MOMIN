import { NextRequest, NextResponse } from 'next/server';
import { getQuranReaderCatalog } from '@/lib/quran-foundation';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'CRON_SECRET is not configured.' }, { status: 503 });
  }
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await getQuranReaderCatalog();
    return NextResponse.json({ synced: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[quran-sync-cron]', error);
    return NextResponse.json({ error: 'Quran Foundation content sync failed.' }, { status: 502 });
  }
}
