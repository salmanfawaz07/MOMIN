import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isConsentVerificationRequestActive, isConsentVerificationTokenFormatValid } from '@/lib/parental-consent-validation';
import { tokenHash } from '@/lib/parental-consent-server';
import { rateLimit } from '@/lib/ratelimit';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
const PARENT_COOKIE = 'momin-parent-consent-session';
const PARENT_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  if (!(await rateLimit(`parent-consent-verify:${tokenHash(ip)}`, 10, 60 * 60 * 1000))) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
  }
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid link.' }, { status: 400 }); }
  const parsed = z.object({ token: z.string().refine(isConsentVerificationTokenFormatValid) }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'This consent link is invalid or expired.' }, { status: 400 });
  const session = randomBytes(32).toString('base64url');
  const admin = createAdminClient();
  const { data: candidate, error: candidateError } = await admin.from('parental_consent_requests')
    .select('status,token_expires_at')
    .eq('verification_token_hash', tokenHash(parsed.data.token))
    .maybeSingle();
  if (candidateError) {
    console.error('[parent-consent-verify-lookup]', candidateError);
    return NextResponse.json({ error: 'Could not verify this consent link.' }, { status: 500 });
  }
  if (!candidate || !isConsentVerificationRequestActive(candidate.status, candidate.token_expires_at)) {
    return NextResponse.json({ error: 'This consent link is invalid, expired or already used.' }, { status: 400 });
  }
  const { data, error } = await admin.from('parental_consent_requests').update({
    status: 'email_verified',
    email_verified_at: new Date().toISOString(),
    verification_token_hash: null,
    parent_session_hash: tokenHash(session),
    parent_session_expires_at: new Date(Date.now() + PARENT_SESSION_TTL_SECONDS * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('verification_token_hash', tokenHash(parsed.data.token))
    .eq('status', 'pending')
    .gt('token_expires_at', new Date().toISOString())
    .select('id').maybeSingle();
  if (error) {
    console.error('[parent-consent-verify]', error);
    return NextResponse.json({ error: 'Could not verify this consent link.' }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: 'This consent link is invalid, expired or already used.' }, { status: 400 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(PARENT_COOKIE, session, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax',
    path: '/', maxAge: PARENT_SESSION_TTL_SECONDS,
  });
  return response;
}
