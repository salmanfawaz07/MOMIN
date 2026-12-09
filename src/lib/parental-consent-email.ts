import 'server-only';
import { requireServerEnv } from '@/lib/env';

export function parentalConsentEmailConfigurationIssue() {
  const required = ['RESEND_API_KEY', 'PARENTAL_CONSENT_FROM_EMAIL', 'NEXT_PUBLIC_SITE_URL'];
  const missing = required.filter((name) => !process.env[name]?.trim());
  if (missing.length) return `Missing server configuration: ${missing.join(', ')}.`;
  try {
    const siteUrl = new URL(process.env.NEXT_PUBLIC_SITE_URL!);
    if (!['http:', 'https:'].includes(siteUrl.protocol)) return 'NEXT_PUBLIC_SITE_URL must use HTTP or HTTPS.';
    if (process.env.NODE_ENV === 'production' && siteUrl.protocol !== 'https:') {
      return 'NEXT_PUBLIC_SITE_URL must use HTTPS in production.';
    }
  } catch {
    return 'NEXT_PUBLIC_SITE_URL must be a valid absolute URL.';
  }
  return null;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] ?? char);
}

export async function sendParentalConsentEmail(to: string, token: string, expiresMinutes: number) {
  const apiKey = requireServerEnv('RESEND_API_KEY');
  const from = requireServerEnv('PARENTAL_CONSENT_FROM_EMAIL');
  const siteUrl = requireServerEnv('NEXT_PUBLIC_SITE_URL').replace(/\/$/, '');
  const actionUrl = new URL('/parental-consent/verify', siteUrl);
  actionUrl.searchParams.set('token', token);
  const safeUrl = escapeHtml(actionUrl.toString());
  const safeEmail = escapeHtml(to);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'MOMIN — review a parent/guardian consent request',
      html: `<div style="background:#071d17;padding:36px 16px;color:#f3f5ef;font-family:Arial,sans-serif"><div style="max-width:560px;margin:auto;background:#101b18;border:1px solid #c5a45a;border-radius:16px;padding:32px"><div style="color:#d5b86b;font-size:24px;font-weight:700;letter-spacing:5px">MOMIN</div><h1 style="font-size:22px;margin-top:28px">Parent/guardian consent request</h1><p>A young person has asked MOMIN to contact you about a parent or legal guardian consent request. This email link only confirms access to this email address; it does not verify your identity, age or relationship to the child.</p><p>Review the information and consent details before deciding. The request expires in ${expiresMinutes} minutes.</p><p><a href="${safeUrl}" style="display:inline-block;background:#c5a45a;color:#101613;padding:13px 20px;border-radius:8px;text-decoration:none;font-weight:700">Review request</a></p><p style="font-size:12px;color:#c6ccc6">Sent to ${safeEmail}. If you did not expect this message, you may ignore it. Do not forward the link.</p><p style="font-size:12px;color:#c6ccc6">Questions: mohammedsalmanfawaz@gmail.com</p></div></div>`,
    }),
    cache: 'no-store',
  });
  if (!response.ok) {
    console.error('[parent-consent-email]', response.status);
    throw new Error('Parent consent email delivery failed');
  }
}

export async function sendConsentNotice(to: string, subject: string, text: string) {
  const apiKey = requireServerEnv('RESEND_API_KEY');
  const from = requireServerEnv('PARENTAL_CONSENT_FROM_EMAIL');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, text }),
    cache: 'no-store',
  });
  if (!response.ok) {
    console.error('[parent-consent-notice]', response.status);
    throw new Error('Parent consent notice delivery failed');
  }
}
