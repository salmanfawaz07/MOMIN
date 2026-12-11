import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rateLimit } from '../src/lib/ratelimit.ts';

const original = {
  vercel: process.env.VERCEL,
  nodeEnv: process.env.NODE_ENV,
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
  fetch: globalThis.fetch,
  error: console.error,
  warn: console.warn,
};

function restoreEnvironment() {
  for (const [key, value] of [
    ['VERCEL', original.vercel],
    ['NODE_ENV', original.nodeEnv],
    ['UPSTASH_REDIS_REST_URL', original.url],
    ['UPSTASH_REDIS_REST_TOKEN', original.token],
  ] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  globalThis.fetch = original.fetch;
  console.error = original.error;
  console.warn = original.warn;
}

test('production uses process-local limits when Upstash is not configured', async () => {
  process.env.VERCEL = '1';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  console.warn = () => {};
  try {
    assert.equal(await rateLimit('test:user:local-fallback', 1, 60_000), 'allowed');
    assert.equal(await rateLimit('test:user:local-fallback', 1, 60_000), 'limited');
  } finally {
    restoreEnvironment();
  }
});

test('production distinguishes a reached limit from an Upstash failure', async () => {
  process.env.VERCEL = '1';
  process.env.UPSTASH_REDIS_REST_URL = 'https://test.upstash.io';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
  console.error = () => {};
  console.warn = () => {};
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ result: 121 }), { status: 200 });
    assert.equal(await rateLimit('test:user', 120, 60_000), 'limited');

    globalThis.fetch = async () => new Response('Unauthorized', { status: 401 });
    assert.equal(await rateLimit('test:user', 120, 60_000), 'unavailable');
  } finally {
    restoreEnvironment();
  }
});
