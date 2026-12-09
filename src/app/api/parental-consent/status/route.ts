import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { tokenHash, maskEmail } from '@/lib/parental-consent-server';
import { rateLimit } from '@/lib/ratelimit';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
const COOKIE_NAME = 'momin-parent-consent-child';

export async function GET() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return NextResponse.json({ error: 'Consent request not found.' }, { status: 404 });
  if (!(await rateLimit(`parent-consent-status:${tokenHash(token)}`, 30, 60 * 60 * 1000))) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
  }
  const admin = createAdminClient();
  const { data, error } = await admin.from('parental_consent_requests')
    .select('id,status,guardian_email,adult_verification_status,policy_version,consent_granted_at,consent_withdrawn_at,token_expires_at,parent_session_expires_at')
    .eq('child_session_hash', tokenHash(token)).gt('child_session_expires_at', new Date().toISOString()).maybeSingle();
  if (error) {
    console.error('[parent-consent-status]', error);
    return NextResponse.json({ error: 'Could not load consent status.' }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: 'Consent request not found.' }, { status: 404 });
  let status = data.status;
  const pendingExpired = status === 'pending' && data.token_expires_at && new Date(data.token_expires_at) <= new Date();
  const parentSessionExpired = status === 'email_verified' && data.parent_session_expires_at && new Date(data.parent_session_expires_at) <= new Date();
  if (pendingExpired || parentSessionExpired) {
    const { data: expired, error: expiryError } = await admin.from('parental_consent_requests').update({
      status: 'consent_expired', verification_token_hash: null, parent_session_hash: null,
      parent_session_expires_at: null, token_expires_at: null, updated_at: new Date().toISOString(),
    }).eq('id', data.id).eq('status', status).select('id').maybeSingle();
    if (expiryError) {
      console.error('[parent-consent-expire]', expiryError);
      return NextResponse.json({ error: 'Could not update expired consent status.' }, { status: 500 });
    }
    if (expired) status = 'consent_expired';
    else {
      const { data: latest, error: latestError } = await admin.from('parental_consent_requests')
        .select('status').eq('id', data.id).maybeSingle();
      if (latestError || !latest) {
        console.error('[parent-consent-expire-race]', latestError);
        return NextResponse.json({ error: 'Could not load the current consent status.' }, { status: 500 });
      }
      status = latest.status;
    }
  }
  return NextResponse.json({
    ...data,
    status,
    token_expires_at: undefined,
    parent_session_expires_at: undefined,
    guardian_email: maskEmail(data.guardian_email),
    account_created: false,
    adult_verification_available: false,
  }, { headers: { 'cache-control': 'no-store' } });
}
