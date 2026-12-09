/**
 * Best-effort, in-memory rate limiting for the AI endpoint.
 *
 * This protects the owner's NVIDIA credits from a runaway client or abuse on a
 * single server instance. It is intentionally simple: for a multi-instance
 * deployment, back it with Redis or the database instead.
 */

export const AI_RATE_LIMIT = 30;
export const AI_RATE_WINDOW_MS = 5 * 60_000;

const buckets = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Records a hit for `key` and reports whether it is allowed.
 * `now` is injectable so tests do not need to wait for real time to pass.
 */
export function checkRateLimit(
  key: string,
  now: number = Date.now(),
): RateLimitResult {
  const cutoff = now - AI_RATE_WINDOW_MS;
  const hits = (buckets.get(key) ?? []).filter((time) => time > cutoff);

  if (hits.length >= AI_RATE_LIMIT) {
    buckets.set(key, hits);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((hits[0] + AI_RATE_WINDOW_MS - now) / 1000),
      ),
    };
  }

  hits.push(now);
  buckets.set(key, hits);
  return {
    allowed: true,
    remaining: AI_RATE_LIMIT - hits.length,
    retryAfterSeconds: 0,
  };
}

/** Clears all counters. Intended for tests. */
export function resetRateLimits(): void {
  buckets.clear();
}
