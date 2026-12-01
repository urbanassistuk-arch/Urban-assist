// Supabase Edge Function: match-cascade
// Triggered by:
//   - On booking insert (via DB webhook → /functions/v1/match-cascade)
//   - Scheduled (cron) to expire stale offers and sweep orphaned pending_match bookings
//
// Deploy: supabase functions deploy match-cascade --no-verify-jwt
// Cron:   `* * * * *` (every minute) — see migration 202607220004.

// @ts-expect-error Deno globals
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
// @ts-expect-error
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
// @ts-expect-error
import { Redis } from 'https://esm.sh/@upstash/redis@1.41.0';
import { captureEdgeException, timedFetch } from '../_shared/sentry.ts';
import { runCascadeTick, sendNext } from './cascade.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const REDIS_URL = Deno.env.get('UPSTASH_REDIS_REST_URL')!;
const REDIS_TOKEN = Deno.env.get('UPSTASH_REDIS_REST_TOKEN')!;
const EDGE_FUNCTION_SECRET = Deno.env.get('EDGE_FUNCTION_SECRET') ?? '';
const OFFER_TTL = 90;

const db = createClient(SUPABASE_URL, SERVICE, {
  auth: { persistSession: false },
  global: { fetch: timedFetch(15_000) },
});
const redis = new Redis({
  url: REDIS_URL,
  token: REDIS_TOKEN,
  signal: () => AbortSignal.timeout(5_000),
  retry: { retries: 1, backoff: () => 50 },
});

serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!isAuthorized(req)) return json({ error: 'unauthorized' }, 401);

  try {
    const url = new URL(req.url);
    const mode = url.searchParams.get('mode') ?? 'tick';

    if (mode === 'kickoff') {
      const body = await req.json().catch(() => null);
      const bookingId = typeof body?.booking_id === 'string' ? body.booking_id : null;
      if (!bookingId || !isUuid(bookingId)) {
        return json({ error: 'invalid_booking_id' }, 400);
      }
      await sendNext({ db, redis, offerTtlSeconds: OFFER_TTL }, bookingId);
      return new Response('ok');
    }

    const result = await runCascadeTick({ db, redis, offerTtlSeconds: OFFER_TTL });
    return json(result);
  } catch (err) {
    console.error('[match-cascade] unhandled error:', err instanceof Error ? err.message : err);
    await captureEdgeException('match-cascade', err);
    return json({ error: 'internal_error' }, 500);
  }
});

// Constant-time string compare: no early exit on first mismatch, so a remote
// timing side-channel cannot guess the secret byte-by-byte. Lengths are folded
// into the accumulator so different-length inputs still take the same path.
function timingSafeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const max = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < max; i++) {
    diff |= a.charCodeAt(i % a.length) ^ b.charCodeAt(i % b.length);
  }
  return diff === 0;
}

function isAuthorized(req: Request): boolean {
  const secret = req.headers.get('x-edge-function-secret') ?? '';
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  // Service-role-as-bearer is kept for manual/legacy invocation (pg_net triggers
  // send EDGE_FUNCTION_SECRET); both branches compare in constant time.
  return Boolean(
    (EDGE_FUNCTION_SECRET &&
      (timingSafeEqual(secret, EDGE_FUNCTION_SECRET) ||
        timingSafeEqual(bearer, EDGE_FUNCTION_SECRET))) ||
      (SERVICE && timingSafeEqual(bearer, SERVICE)),
  );
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
