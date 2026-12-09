import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { tokenHash } from '@/lib/parental-consent-server';
import { rateLimit } from '@/lib/ratelimit';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
const COOKIE_NAME = 'momin-parent-consent-session';

export async function GET() {
  const session = (await cookies()).get(COOKIE_NAME)?.value;
  if (!session) return NextResponse.json({ error: 'Open the consent link sent by email.' }, { status: 401 });
  if (!(await rateLimit(`parent-consent-view:${tokenHash(session)}`, 30, 60 * 60 * 1000))) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
  }
  const admin = createAdminClient();
  const { data, error } = await admin.from('parental_consent_requests')
    .select('id,child_date_of_birth,guardian_name,guardian_email,relationship,status,adult_verification_status,policy_version,consent_granted_at,consent_withdrawn_at')
    .eq('parent_session_hash', tokenHash(session))
    .gt('parent_session_expires_at', new Date().toISOString()).maybeSingle();
  if (error) {
    console.error('[parent-consent-parent-view]', error);
    return NextResponse.json({ error: 'Could not load the consent request.' }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: 'Consent request not found or expired.' }, { status: 404 });
  return NextResponse.json(data, { headers: { 'cache-control': 'no-store' } });
}

export async function POST(request: Request) {
  const session = (await cookies()).get(COOKIE_NAME)?.value;
  if (!session) return NextResponse.json({ error: 'Open the consent link sent by email.' }, { status: 401 });
  if (!(await rateLimit(`parent-consent-decision:${tokenHash(session)}`, 5, 60 * 60 * 1000))) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
  }
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
  const parsed = z.object({
    decision: z.enum(['grant', 'reject']),
    guardian_name: z.string().trim().min(2).max(160),
    terms_accepted: z.boolean(),
    privacy_acknowledged: z.boolean(),
    policy_version: z.literal('2026-12-10'),
  }).safeParse(body);
  if (!parsed.success || (parsed.data.decision === 'grant' && (!parsed.data.terms_accepted || !parsed.data.privacy_acknowledged))) {
    return NextResponse.json({ error: 'Review and complete the required consent fields.' }, { status: 400 });
  }
  const admin = createAdminClient();
  const { data: existing, error: lookupError } = await admin.from('parental_consent_requests')
    .select('id,status').eq('parent_session_hash', tokenHash(session))
    .gt('parent_session_expires_at', new Date().toISOString()).maybeSingle();
  if (lookupError) {
    console.error('[parent-consent-parent-lookup]', lookupError);
    return NextResponse.json({ error: 'Could not load the consent request.' }, { status: 500 });
  }
  if (!existing) return NextResponse.json({ error: 'Consent request not found or expired.' }, { status: 404 });
  if (existing.status !== 'email_verified') return NextResponse.json({ error: 'This request has already been decided or expired.' }, { status: 409 });

  const granted = parsed.data.decision === 'grant';
  const nextStatus = granted ? 'adult_verification_pending' : 'consent_rejected';
  const { data, error } = await admin.from('parental_consent_requests').update({
    guardian_name: parsed.data.guardian_name,
    status: nextStatus,
    adult_verification_status: granted ? 'pending' : 'rejected',
    parent_consent_submitted_at: new Date().toISOString(),
    terms_accepted: granted && parsed.data.terms_accepted,
    privacy_acknowledged: granted && parsed.data.privacy_acknowledged,
    policy_version: parsed.data.policy_version,
    updated_at: new Date().toISOString(),
  }).eq('id', existing.id).eq('status', 'email_verified').select('id,status').maybeSingle();
  if (error || !data) {
    console.error('[parent-consent-decision]', error);
    return NextResponse.json({ error: 'Could not record this decision.' }, { status: 500 });
  }
  return NextResponse.json({
    status: data.status,
    adult_verification_available: false,
    message: granted
      ? 'Email access and consent were recorded. This does not verify adult identity or parental relationship; the account remains pending.'
      : 'The request was rejected. No child account was created.',
  });
}
