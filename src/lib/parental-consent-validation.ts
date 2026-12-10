const CONSENT_TOKEN = /^[A-Za-z0-9_-]{40,60}$/;

export function isConsentVerificationTokenFormatValid(token: unknown): token is string {
  return typeof token === 'string' && CONSENT_TOKEN.test(token);
}

export function isConsentVerificationRequestActive(
  status: string | null,
  expiresAt: string | null,
  now = Date.now(),
) {
  if (status !== 'pending' || !expiresAt) return false;
  const expiryTime = Date.parse(expiresAt);
  return Number.isFinite(expiryTime) && expiryTime > now;
}
