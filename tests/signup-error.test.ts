import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signupErrorMessage } from '../src/lib/signup-error.ts';

test('signup errors give safe, actionable messages without exposing upstream details', () => {
  assert.match(signupErrorMessage({ code: 'weak_password', status: 422 }), /stronger password/i);
  assert.match(signupErrorMessage({ code: 'email_address_invalid', status: 422 }), /valid email/i);
  assert.match(signupErrorMessage({ code: 'user_already_exists', status: 422 }), /sign in or reset your password/i);
  assert.match(signupErrorMessage({ code: 'over_email_send_rate_limit', status: 429 }), /wait a moment/i);
  assert.doesNotMatch(signupErrorMessage({ code: 'validation_failed', status: 422, message: 'Database constraint detail' }), /Database constraint detail/);
});

test('signup errors explain service and connection failures', () => {
  assert.match(signupErrorMessage({ status: 503 }), /temporarily unavailable/i);
  assert.match(signupErrorMessage(new Error('fetch failed')), /connection/i);
});
