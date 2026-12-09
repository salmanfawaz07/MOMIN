import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { sendConsentNotice } from '@/lib/parental-consent-email';
import { tokenHash } from '@/lib/parental-consent-server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { rateLimit } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';
const CHILD_COOKIE = 'momin-parent-consent-child';
const PARENT_COOKIE = 'momin-parent-consent-session';
const WITHDRAWABLE = ['pending', 'email_verified', 'adult_verification_pending', 'consent_granted'];

export async function POST() {
  const cookieStore = await cookies();
  const admin = createAdminClient();
  const sb = await createClient();
  const { data: { user }, error: authError } = await sb.auth.getUser();
  if (authError) {
    console.error('[parent-consent-withdraw-auth]', authError);
    return NextResponse.json({ error: 'Could not verify the account.' }, { status: 500 });
  }
  let request: { id: string; status: string; child_user_id: string | null; guardian_email: string } | null = null;
  const parentSession = cookieStore.get(PARENT_COOKIE)?.value;
  const childSession = cookieStore.get(CHILD_COOKIE)?.value;
  const sessionKey = parentSession ?? childSession ?? (user ? `user:${user.id}` : null);
  if (sessionKey && !(await rateLimit(`parent-consent-withdraw:${tokenHash(sessionKey)}`, 5, 60 * 60 * 1000))) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
  }

  if (parentSession) {
    const { data } = await admin.from('parental_consent_requests')
      .select('id,status,child_user_id,guardian_email')
      .eq('parent_session_hash', tokenHash(parentSession))
      .gt('parent_session_expires_at', new Date().toISOString()).maybeSingle();
    request = data;
  }
  if (!request && childSession) {
    const { data } = await admin.from('parental_consent_requests')
      .select('id,status,child_user_id,guardian_email')
      .eq('child_session_hash', tokenHash(childSession))
      .gt('child_session_expires_at', new Date().toISOString()).maybeSingle();
    request = data;
  }
  if (!request) {
    if (user) {
      const { data, error } = await admin.from('parental_consent_requests')
        .select('id,status,child_user_id,guardian_email').eq('child_user_id', user.id).maybeSingle();
      if (error) {
        console.error('[parent-consent-withdraw-lookup]', error);
        return NextResponse.json({ error: 'Could not find the consent record.' }, { status: 500 });
      }
      request = data;
    }
  }
  if (!request || !WITHDRAWABLE.includes(request.status)) {
    return NextResponse.json({ error: 'No withdrawable parental-consent request was found.' }, { status: 404 });
  }

  const { data: withdrawn, error: updateError } = await admin.rpc('withdraw_parental_consent', { p_request_id: request.id });
  if (updateError || withdrawn !== true) {
    console.error('[parent-consent-withdraw-update]', updateError);
    return NextResponse.json({ error: 'Could not withdraw consent. The request may have changed; reload and retry.' }, { status: 409 });
  }

  let notificationSent = false;
  try {
    await sendConsentNotice(request.guardian_email, 'MOMIN — parental consent withdrawn', 'Parental consent for the associated MOMIN child account/request was withdrawn. Applicable processing and account features are restricted. Contact mohammedsalmanfawaz@gmail.com with questions.');
    notificationSent = true;
  } catch (error) {
    console.error('[parent-consent-withdraw-notice]', error);
  }
  return NextResponse.json({ ok: true, notification_sent: notificationSent });
}
