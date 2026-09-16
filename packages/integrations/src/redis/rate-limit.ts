import { redis } from './client';
import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';
import type { Duration } from '@upstash/ratelimit';

export type RateLimitResult = { success: boolean; reset: number; remaining?: number };
export type RateLimiter = { limit: (key: string) => Promise<RateLimitResult> };

function windowToSeconds(window: Duration): number {
  const m = String(window).trim().match(/^(\d+)\s*(ms|s|m|h|d)$/);
  if (!m) return 900;
  const n = Number(m[1]);
  switch (m[2]) {
    case 'ms': return Math.max(1, Math.ceil(n / 1000));
    case 's': return n;
    case 'm': return n * 60;
    case 'h': return n * 3600;
    case 'd': return n * 86400;
    default: return 900;
  }
}

// ponytail: per-instance memory limiter; set UPSTASH_* for a shared one.
// The Upstash Ratelimit sliding window needs Lua scripts the in-memory shim
// cannot run, so when Redis is absent we fall back to a local sliding window
// with the same { limit(key) -> { success, reset } } shape. Memory fallback is
// local/CI only; on Vercel limiter() throws (fail closed) — see below.
const memoryBuckets = new Map<string, number[]>();

function memoryLimiter(prefix: string, max: number, window: Duration): RateLimiter {
  const windowSec = windowToSeconds(window);
  const windowMs = windowSec * 1000;
  return {
    async limit(key: string): Promise<RateLimitResult> {
      const now = Date.now();
      const bucket = `${prefix}:${key}`;
      const cutoff = now - windowMs;
      const hits = (memoryBuckets.get(bucket) ?? []).filter((t) => t > cutoff);
      if (hits.length >= max) {
        const oldest = hits[0] ?? now;
        return { success: false, reset: oldest + windowMs, remaining: 0 };
      }
      hits.push(now);
      memoryBuckets.set(bucket, hits);
      return { success: true, reset: now + windowMs, remaining: max - hits.length };
    },
  };
}

export function _clearMemoryRateLimitsForTests() {
  memoryBuckets.clear();
}

function limiter(prefix: string, max: number, window: Duration): RateLimiter {
  const r = redis();
  if (r instanceof Redis) {
    return new Ratelimit({ redis: r, limiter: Ratelimit.slidingWindow(max, window), prefix }) as unknown as RateLimiter;
  }
  // ponytail: VERCEL_ENV is the hosted signal (CI e2e runs `next start` without Upstash
  // against local Supabase and must keep the memory fallback). Throwing here fails every
  // limited route closed with a 500 Sentry can see, instead of silently multiplying
  // budgets per instance.
  if (process.env.VERCEL_ENV) {
    throw new Error('shared_rate_limiter_unavailable: set UPSTASH_REDIS_REST_URL/TOKEN');
  }
  return memoryLimiter(prefix, max, window);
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
  return limiter('rl:payment:intent', 5, '1 h');
}

// Sentry tunnel (apps/*/app/api/monitoring/route.ts). Unauthenticated by design — the
// browser posts error envelopes to our own origin so ad blockers cannot drop them, and the
// public DSN needed to craft one ships in the client bundle. The route pins the destination
// to our own project, so the residual risk is quota exhaustion rather than relaying: burn
// the quota and real errors stop being recorded.
//
// Generous on purpose. One page load legitimately sends several envelopes (an error, a
// pageload transaction, web vitals), so this is meant to stop abuse, not shape normal
// traffic.
export function sentryTunnelRateLimit() {
  return limiter('rl:sentry:tunnel', 120, '1 m');
}

// OTP sends, keyed on the CLIENT IP. Separate from the per-phone budget below because they
// guard different things and cannot share one number: this one bounds enumeration across
// many numbers, so it has to tolerate a real person mistyping their number a few times, and
// it has to tolerate carrier CGNAT where thousands of mobile subscribers share one egress
// address. otpRateLimit()'s 5-per-15-minutes is far too tight for that.
export function otpIpRateLimit() {
  return limiter('rl:otp:ip', 30, '15 m');
}

// OTP sends, keyed on the TARGET phone number. This is where cost abuse actually lives: it
// caps how many messages any single number can be sent regardless of where the requests come
// from, so rotating IP addresses does not help an attacker.
export function otpPhoneRateLimit() {
  return limiter('rl:otp:phone', 5, '15 m');
}

// Admin email+password login: 10 attempts per 15m per ip+email. Generous enough for
// mistypes, tight enough that credential stuffing needs a botnet.
export function adminLoginRateLimit() {
  return limiter('rl:admin:login', 10, '15 m');
}

// Admin TOTP verify: 5 attempts per 15m per user. A 6-digit code has 1M possibilities;
// 5 guesses per window makes brute force infeasible while a real admin who mistypes
// twice is unaffected.
export function adminMfaRateLimit() {
  return limiter('rl:admin:mfa', 5, '15 m');
}

// Authenticated write endpoints (reviews, support, messages, quote): 30 per 15m per
// user. Stops spam/flood without touching normal use.
export function writeRateLimit(name: string) {
  return limiter(`rl:write:${name}`, 30, '15 m');
}

// Cheap public lookups (postcode): 60 per 15m per ip. Bounds enumeration/scraping.
export function lookupRateLimit() {
  return limiter('rl:lookup', 60, '15 m');
}
