const hits = new Map<string, number[]>();
export type RateLimitResult = 'allowed' | 'limited' | 'unavailable';

async function upstashLimit(key: string, limit: number, windowMs: number): Promise<boolean | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
    const endpoint = url.replace(/\/$/, '');
    const script = "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return count";
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(['EVAL', script, '1', `momin:rate:${key}`, String(windowSeconds)]),
      cache: 'no-store',
    });
    if (!response.ok) {
      if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') {
        console.error('[rate-limit] Upstash returned an HTTP error', { status: response.status });
      }
      return null;
    }
    const result = await response.json() as { result?: number };
    const count = Number(result.result);
    if (!Number.isFinite(count)) {
      if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') {
        console.error('[rate-limit] Upstash returned an invalid counter response');
      }
      return null;
    }
    if (count > limit && count === limit + 1 && (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production')) {
      console.warn('[rate-limit] Request limit reached', { limit, windowMs });
    }
    return count <= limit;
  } catch (error) {
    if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') {
      console.error('[rate-limit] Upstash request failed', {
        errorType: error instanceof Error ? error.name : 'unknown',
      });
    }
    return null;
  }
}

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const production = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  const urlConfigured = Boolean(process.env.UPSTASH_REDIS_REST_URL);
  const tokenConfigured = Boolean(process.env.UPSTASH_REDIS_REST_TOKEN);
  const distributedConfigured = urlConfigured && tokenConfigured;
  if (!distributedConfigured && production) {
    console.warn('[rate-limit] Upstash configuration is missing; using process-local limits', { urlConfigured, tokenConfigured });
  }

  const distributed = await upstashLimit(key, limit, windowMs);
  if (distributed !== null) return distributed ? 'allowed' : 'limited';
  if (production && distributedConfigured) return 'unavailable';

  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) { hits.set(key, arr); return 'limited'; }
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) hits.forEach((v, k) => { if (!v.some((t) => now - t < windowMs)) hits.delete(k); });
  return 'allowed';
}
