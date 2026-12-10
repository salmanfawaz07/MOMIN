import { createHash, randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { ageFromDateOfBirth } from '@/lib/age';
import { emailSchema } from '@/lib/schemas';
import { parentalConsentEmailConfigurationIssue, sendParentalConsentEmail } from '@/lib/parental-consent-email';
import { consentTokenTtlMinutes, tokenHash } from '@/lib/parental-consent-server';
import { rateLimit } from '@/lib/ratelimit';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const requestSchema = z.object({
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guardian_name: z.string().trim().min(2).max(160),
  guardian_email: emailSchema,
  relationship: z.enum(['parent', 'legal_guardian']),
});
const COOKIE_NAME = 'momin-parent-consent-child';

function hashRateKey(value: string) {
  return createHash('sha256').update(value).digest('hex').slice(0, 24);
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Check the date of birth and guardian details.' }, { status: 400 });
  const age = ageFromDateOfBirth(parsed.data.date_of_birth);
  if (age === null || age >= 18) return NextResponse.json({ error: 'This request is only for a valid date of birth under 18.' }, { status: 400 });

  const ttlMinutes = consentTokenTtlMinutes();
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const ipAllowed = await rateLimit(`parent-consent-request:ip:${hashRateKey(ip)}`, 20, 60 * 60 * 1000);
  const recipientAllowed = await rateLimit(
    `parent-consent-request:recipient:${hashRateKey(parsed.data.guardian_email.trim().toLowerCase())}`,
    5,
    60 * 60 * 1000,
  );
  if (!ipAllowed || !recipientAllowed) {
    return NextResponse.json({ error: 'Too many requests. Try again later.' }, { status: 429 });
  }
  const emailConfigurationIssue = parentalConsentEmailConfigurationIssue();
  if (emailConfigurationIssue) {
    return NextResponse.json({
      error: `Parent email is not configured. ${emailConfigurationIssue} Add the required values to the server environment and restart the app. No consent request was created.`,
    }, { status: 503 });
  }

  const childCookie = request.cookies.get(COOKIE_NAME)?.value;
  if (childCookie) {
    const admin = createAdminClient();
    const { data: existing, error: existingError } = await admin.from('parental_consent_requests')
      .select('status')
      .eq('child_session_hash', tokenHash(childCookie))
      .gt('child_session_expires_at', new Date().toISOString())
      .maybeSingle();
    if (existingError) {
      console.error('[parent-consent-existing-request]', existingError);
      return NextResponse.json({ error: 'Could not check the existing request.' }, { status: 500 });
    }
    if (existing && ['pending', 'email_verified', 'adult_verification_pending', 'consent_granted'].includes(existing.status)) {
      return NextResponse.json({ error: 'A request is already in progress. Check its current status before starting another.' }, { status: 409 });
    }
  }

  const token = randomBytes(32).toString('base64url');
  const childSession = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000).toISOString();
  const admin = createAdminClient();
  const { data: row, error } = await admin.from('parental_consent_requests').insert({
    child_date_of_birth: parsed.data.date_of_birth,
    guardian_name: parsed.data.guardian_name,
    guardian_email: parsed.data.guardian_email,
    relationship: parsed.data.relationship,
    status: 'pending',
    verification_token_hash: tokenHash(token),
    token_expires_at: expiresAt,
    child_session_hash: tokenHash(childSession),
    child_session_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    policy_version: '2026-12-10',
  }).select('id').single();
  if (error || !row) {
    console.error('[parent-consent-request]', error);
    return NextResponse.json({ error: 'Could not create the consent request.' }, { status: 500 });
  }
  try {
    await sendParentalConsentEmail(parsed.data.guardian_email, token, ttlMinutes);
  } catch (error) {
    console.error('[parent-consent-email-delivery]', error);
    const { error: updateError } = await admin.from('parental_consent_requests').update({
      status: 'consent_expired', verification_token_hash: null, token_expires_at: null,
      child_session_hash: null, child_session_expires_at: null,
      child_date_of_birth: null, guardian_name: 'Removed',
      guardian_email: `removed+${row.id}@invalid.example`,
    }).eq('id', row.id).eq('status', 'pending');
    if (updateError) console.error('[parent-consent-expire-after-delivery-failure]', updateError);
    const { error: auditFailure } = await admin.from('parental_consent_audit').insert({ request_id: row.id, event: 'email_delivery_failed' });
    if (auditFailure) console.error('[parent-consent-audit-email-failure]', auditFailure);
    return NextResponse.json({
      error: 'The email provider rejected or could not deliver the message. Check the server logs, SendPulse API credentials and verified sender address. No account was created; retry after fixing the email setup.',
    }, { status: 503 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(COOKIE_NAME, childSession, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax',
    path: '/', maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}
