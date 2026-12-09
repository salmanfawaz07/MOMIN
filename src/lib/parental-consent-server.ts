import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const CONSENT_POLICY_VERSION = '2026-12-10';

export function createOpaqueToken() {
  return randomBytes(32).toString('base64url');
}

export function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function matchesTokenHash(token: string, expected: string) {
  const actualHash = Buffer.from(tokenHash(token), 'hex');
  const expectedHash = Buffer.from(expected, 'hex');
  return actualHash.length === expectedHash.length && timingSafeEqual(actualHash, expectedHash);
}

export function maskEmail(email: string) {
  const [name, domain] = email.split('@');
  if (!name || !domain) return 'hidden';
  return `${name.slice(0, 1)}${'*'.repeat(Math.min(Math.max(name.length - 1, 2), 8))}@${domain}`;
}

export function consentTokenTtlMinutes() {
  const configured = Number(process.env.PARENTAL_CONSENT_TOKEN_TTL_MINUTES ?? '30');
  if (!Number.isInteger(configured) || configured < 10 || configured > 60) {
    throw new Error('PARENTAL_CONSENT_TOKEN_TTL_MINUTES must be an integer from 10 to 60');
  }
  return configured;
}
