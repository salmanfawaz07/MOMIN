import 'server-only';
import { requireServerEnv } from '@/lib/env';
import { parentalConsentNoticeEmail, parentalConsentRequestEmail } from '@/lib/parental-consent-email-content';
import { missingSendPulseConfiguration } from '@/lib/sendpulse-api';
import { sendTransactionalEmail } from '@/lib/sendpulse-email';

export function parentalConsentEmailConfigurationIssue() {
  const missing = [
    ...missingSendPulseConfiguration(process.env),
    ...(!process.env.NEXT_PUBLIC_SITE_URL?.trim() ? ['NEXT_PUBLIC_SITE_URL'] : []),
  ];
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

export async function sendParentalConsentEmail(to: string, token: string, expiresMinutes: number) {
  const siteUrl = requireServerEnv('NEXT_PUBLIC_SITE_URL').replace(/\/$/, '');
  const actionUrl = new URL('/parental-consent/verify', siteUrl);
  actionUrl.searchParams.set('token', token);
  await sendTransactionalEmail(parentalConsentRequestEmail(to, actionUrl.toString(), expiresMinutes));
}

export async function sendConsentNotice(to: string, subject: string, text: string) {
  await sendTransactionalEmail(parentalConsentNoticeEmail(to, subject, text));
}
