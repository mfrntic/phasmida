/**
 * Simple in-memory rate limiter (best effort for local/dev and single instance runtime)
 */

const rateLimitStore = new Map();

export function checkRateLimit(key, limit = 10, windowMs = 60_000) {
  const now = Date.now();
  const windowStart = now - windowMs;

  const timestamps = rateLimitStore.get(key) || [];
  const freshTimestamps = timestamps.filter((ts) => ts > windowStart);

  if (freshTimestamps.length >= limit) {
    const retryAfterMs = Math.max(windowMs - (now - freshTimestamps[0]), 0);
    return {
      allowed: false,
      limit,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      remaining: 0,
    };
  }

  freshTimestamps.push(now);
  rateLimitStore.set(key, freshTimestamps);

  return {
    allowed: true,
    limit,
    retryAfterSeconds: 0,
    remaining: Math.max(limit - freshTimestamps.length, 0),
  };
}

export function createRateLimitHeaders(rateLimitResult) {
  const headers = {
    'X-RateLimit-Limit': String(rateLimitResult.limit),
    'X-RateLimit-Remaining': String(rateLimitResult.remaining),
  };

  if (!rateLimitResult.allowed) {
    headers['Retry-After'] = String(rateLimitResult.retryAfterSeconds);
  }

  return headers;
}
