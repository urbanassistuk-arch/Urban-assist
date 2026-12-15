import { redis } from './client';
import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';
import type { Duration } from '@upstash/ratelimit';

export type RateLimitResult = { success: boolean; reset: number; remaining?: number };
export type RateLimiter = { limit: (key: string) => Promise<RateLimitResult> };

export const MAX_MEMORY_BUCKETS = 10_000;
export const REDIS_LIMIT_TIMEOUT_MS = 400;

function windowToSeconds(window: Duration): number {
  const m = String(window)
    .trim()
    .match(/^(\d+)\s*(ms|s|m|h|d)$/);
  if (!m) return 900;
  const n = Number(m[1]);
  switch (m[2]) {
    case 'ms':
      return Math.max(1, Math.ceil(n / 1000));
    case 's':
      return n;
    case 'm':
      return n * 60;
    case 'h':
      return n * 3600;
    case 'd':
      return n * 86400;
    default:
      return 900;
  }
}

const memoryBuckets = new Map<string, number[]>();
const memoryLimiterCache = new Map<string, RateLimiter>();
const ephemeralCache = new Map<string, number>();
const remoteLimiterCache = new WeakMap<Redis, Map<string, RateLimiter>>();

function trimEphemeralCache() {
  while (ephemeralCache.size >= MAX_MEMORY_BUCKETS) {
    const oldest = ephemeralCache.keys().next().value;
    if (oldest === undefined) break;
    ephemeralCache.delete(oldest);
  }
}

function memoryLimiter(prefix: string, max: number, window: Duration): RateLimiter {
  const cacheKey = `${prefix}:${max}:${window}`;
  const existing = memoryLimiterCache.get(cacheKey);
  if (existing) return existing;

  const windowSec = windowToSeconds(window);
  const windowMs = windowSec * 1000;
  const instance: RateLimiter = {
    async limit(key: string): Promise<RateLimitResult> {
      const now = Date.now();
      const bucket = `${prefix}:${key}`;
      const cutoff = now - windowMs;
      const hits = (memoryBuckets.get(bucket) ?? []).filter((t) => t > cutoff);
      if (hits.length >= max) {
        if (hits.length > 0) {
          memoryBuckets.delete(bucket);
          memoryBuckets.set(bucket, hits);
        }
        const oldest = hits[0] ?? now;
        return { success: false, reset: oldest + windowMs, remaining: 0 };
      }
      hits.push(now);
      if (memoryBuckets.has(bucket)) {
        memoryBuckets.delete(bucket);
      } else {
        while (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
          const oldest = memoryBuckets.keys().next().value;
          if (oldest === undefined) break;
          memoryBuckets.delete(oldest);
        }
      }
      memoryBuckets.set(bucket, hits);
      return { success: true, reset: now + windowMs, remaining: max - hits.length };
    },
  };
  memoryLimiterCache.set(cacheKey, instance);
  return instance;
}

export function _clearMemoryRateLimitsForTests() {
  memoryBuckets.clear();
  ephemeralCache.clear();
}

export function _memoryBucketCountForTests(): number {
  return memoryBuckets.size;
}

function buildRemoteLimiter(
  r: Redis,
  prefix: string,
  max: number,
  window: Duration,
  fallback: RateLimiter,
  failClosed = false,
): RateLimiter {
  let byPolicy = remoteLimiterCache.get(r);
  if (!byPolicy) {
    byPolicy = new Map();
    remoteLimiterCache.set(r, byPolicy);
  }
  const cacheKey = `${prefix}:${max}:${window}:${failClosed}`;
  const cached = byPolicy.get(cacheKey);
  if (cached) return cached;

  const upstash = new Ratelimit({
    redis: r,
    limiter: Ratelimit.slidingWindow(max, window),
    prefix,
    ephemeralCache,
  });

  const wrapped: RateLimiter = {
    async limit(key: string): Promise<RateLimitResult> {
      trimEphemeralCache();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const res = await Promise.race([
          upstash.limit(key),
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error('rate_limit_timeout')),
              REDIS_LIMIT_TIMEOUT_MS,
            );
          }),
        ]);
        return { success: res.success, reset: res.reset, remaining: res.remaining };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (failClosed) {
          // Aikido 16: a per-instance memory budget multiplies the attempt limit by the
          // instance count, which is no limit for a 6-digit code. Refuse instead.
          console.warn('[rate-limit] redis unavailable, failing closed:', prefix, message);
          return { success: false, reset: Date.now() + 60_000, remaining: 0 };
        }
        console.warn('[rate-limit] redis unavailable, using local fallback:', prefix, message);
        return fallback.limit(key);
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    },
  };

  byPolicy.set(cacheKey, wrapped);
  return wrapped;
}

function limiter(prefix: string, max: number, window: Duration, failClosed = false): RateLimiter {
  const r = redis();
  const fallback = memoryLimiter(prefix, max, window);
  if (r instanceof Redis) {
    return buildRemoteLimiter(r, prefix, max, window, fallback, failClosed);
  }
  // VERCEL_ENV is the hosted signal (CI e2e runs `next start` without Upstash
  // against local Supabase and keeps memory fallback). Throwing fails closed on Vercel.
  if (process.env.VERCEL_ENV) {
    throw new Error('shared_rate_limiter_unavailable: set UPSTASH_REDIS_REST_URL/TOKEN');
  }
  return fallback;
}

/** Formats a standard 429 JSON response with Retry-After in whole seconds (>= 1). */
export function rateLimited(
  result?: Partial<RateLimitResult> | null,
  error = 'too_many_requests',
  fallbackSeconds = 60,
): Response {
  const reset =
    typeof result?.reset === 'number' && Number.isFinite(result.reset) ? result.reset : 0;
  const retryAfter =
    reset > 0 ? Math.max(1, Math.ceil((reset - Date.now()) / 1000)) : Math.max(1, fallbackSeconds);
  return Response.json(
    { error },
    {
      status: 429,
      headers: { 'Retry-After': String(retryAfter) },
    },
  );
}

/** True when Upstash is configured and budgets are shared across instances. */
export function hasSharedRateLimit(): boolean {
  return redis() instanceof Redis;
}

export function bookingCreateRateLimit() {
  return limiter('rl:booking:create', 10, '1 h');
}

export function offerRespondRateLimit() {
  return limiter('rl:offer:respond', 20, '1 h');
}

export function paymentIntentRateLimit() {
  return limiter('rl:payment:intent', 10, '15 m');
}

export function chefBookingRateLimit() {
  return limiter('rl:chef:create', 5, '1 h');
}

export function payoutRateLimit() {
  return limiter('rl:stripe:payout', 5, '1 h');
}

export function stripeConnectRateLimit() {
  return limiter('rl:stripe:connect', 10, '15 m');
}

export function photoUploadRateLimit() {
  return limiter('rl:provider:photo', 20, '1 h');
}

export function sentryTunnelRateLimit() {
  return limiter('rl:sentry:tunnel', 120, '1 m');
}

export function otpIpRateLimit() {
  return limiter('rl:otp:ip', 30, '15 m');
}

export function otpPhoneRateLimit() {
  return limiter('rl:otp:phone', 5, '15 m');
}

export function otpPhoneDailyRateLimit() {
  return limiter('rl:otp:phone:daily', 12, '24 h');
}

export function adminLoginRateLimit() {
  return limiter('rl:admin:login', 10, '15 m', true);
}

export function adminLoginIpRateLimit() {
  return limiter('rl:admin:login:ip', 20, '15 m', true);
}

export function adminMfaRateLimit() {
  return limiter('rl:admin:mfa', 5, '15 m', true);
}

export function adminPasswordRateLimit() {
  return limiter('rl:admin:password', 5, '15 m', true);
}

export function adminExportRateLimit() {
  return limiter('rl:admin:export', 10, '15 m');
}

// Aikido 18: each chef "discuss" re-runs paid LLM triage, so keep it far below writeRateLimit.
export function chefDiscussRateLimit() {
  return limiter('rl:chef-discuss', 5, '1 h');
}

export function writeRateLimit(name: string) {
  return limiter(`rl:write:${name}`, 30, '15 m');
}

export function accountExportRateLimit() {
  return limiter('rl:account:export', 3, '1 h');
}

export function lookupRateLimit() {
  return limiter('rl:lookup', 60, '15 m');
}

export function providerLocationRateLimit() {
  return limiter('rl:provider:location', 120, '15 m');
}

export function jobStartCodeRateLimit() {
  return limiter('rl:job:start-code', 5, '15 m');
}

export function cspReportRateLimit() {
  return limiter('rl:csp:report', 30, '1 m');
}

export function adminActionRateLimit(name: string, max = 20, window: Duration = '15 m') {
  return limiter(`rl:admin:${name}`, max, window);
}
