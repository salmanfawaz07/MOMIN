import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/ratelimit';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const limitResult = await rateLimit(`export:${user.id}`, 5, 3_600_000);
  if (limitResult === 'limited') return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  if (limitResult === 'unavailable') return NextResponse.json({ error: 'Request protection is temporarily unavailable' }, { status: 503 });
  // All reads use the user's own session, so Row Level Security guarantees only their rows are returned.
  const out: Record<string, unknown> = { exported_at: new Date().toISOString() };
  for (const t of ['profiles', 'categories', 'habits', 'habit_schedules', 'notification_preferences']) {
    const { data, error } = await sb.from(t).select('*');
    if (error) return NextResponse.json({ error: 'Export failed' }, { status: 500 });
    out[t] = data;
  }
  const rows: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('habit_completions').select('*').order('local_date').order('id').range(from, from + 999);
    if (error) return NextResponse.json({ error: 'Export failed' }, { status: 500 });
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  out.habit_completions = rows;
  return new NextResponse(JSON.stringify(out, null, 2), { headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="momin-export.json"', 'cache-control': 'no-store' } });
}
