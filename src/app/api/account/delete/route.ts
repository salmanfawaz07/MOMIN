import { NextResponse, type NextRequest } from 'next/server';
import { rateLimit } from '@/lib/ratelimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== req.headers.get('host')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const limitResult = await rateLimit(`delete:${user.id}`, 5, 3_600_000);
  if (limitResult === 'limited') return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  if (limitResult === 'unavailable') return NextResponse.json({ error: 'Request protection is temporarily unavailable' }, { status: 503 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body.confirm !== 'string' || body.confirm.trim().toLowerCase() !== (user.email ?? '').toLowerCase()) return NextResponse.json({ error: 'Confirmation did not match' }, { status: 400 });
  try {
    const admin = createAdminClient(); // service role: server-side only
    const files = await admin.storage.from('avatars').list(user.id);
    if (files.data?.length) await admin.storage.from('avatars').remove(files.data.map((f) => `${user.id}/${f.name}`));
    for (const folder of ['posts', 'messages']) {
      const communityFiles = await admin.storage.from('community-media').list(`${user.id}/${folder}`, { limit: 1000 });
      if (communityFiles.data?.length) {
        await admin.storage.from('community-media').remove(communityFiles.data.map((f) => `${user.id}/${folder}/${f.name}`));
      }
    }
    const { error } = await admin.auth.admin.deleteUser(user.id); // cascades to every owned row
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[delete-account]', e);
    return NextResponse.json({ error: 'Could not delete account' }, { status: 500 });
  }
}
