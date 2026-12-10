const hits = new Map<string, number[]>();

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
    if (!response.ok) return null;
    const result = await response.json() as { result?: number };
    const count = Number(result.result);
    return Number.isFinite(count) ? count <= limit : null;
  } catch {
    return null;
  }
}

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const distributed = await upstashLimit(key, limit, windowMs);
  if (distributed !== null) return distributed;
  if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') {
    return false;
  }
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) { hits.set(key, arr); return false; }
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) hits.forEach((v, k) => { if (!v.some((t) => now - t < windowMs)) hits.delete(k); });
  return true;
}
