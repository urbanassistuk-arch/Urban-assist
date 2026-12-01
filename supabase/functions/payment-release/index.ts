// Releases provider earnings for completed, settled bookings.
// Invoke from a trusted scheduler with Authorization: Bearer EDGE_FUNCTION_SECRET
// or x-edge-function-secret: EDGE_FUNCTION_SECRET.

// @ts-expect-error Deno globals
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
// @ts-expect-error Deno remote import
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
// @ts-expect-error Deno remote import
import Stripe from 'https://esm.sh/stripe@23.1.0?target=denonext';
import { captureEdgeException, timedFetch } from '../_shared/sentry.ts';
import {
  isAuthorizedRequest,
  releaseBookingWithDeps,
  STRIPE_API_VERSION,
  STRIPE_MAX_NETWORK_RETRIES,
  STRIPE_TIMEOUT_MS,
} from './release.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const EDGE_FUNCTION_SECRET = Deno.env.get('EDGE_FUNCTION_SECRET') ?? '';
const STRIPE_SECRET_KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? '';

const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
  global: { fetch: timedFetch(15_000) },
});
// Kept in step with packages/integrations/src/stripe/client.ts (stripe@23.1.0,
// apiVersion 2026-10-28.endive, timeout, maxNetworkRetries).
const stripe = STRIPE_SECRET_KEY
  ? new Stripe(STRIPE_SECRET_KEY, {
      apiVersion: STRIPE_API_VERSION,
      timeout: STRIPE_TIMEOUT_MS,
      maxNetworkRetries: STRIPE_MAX_NETWORK_RETRIES,
    })
  : null;

serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!isAuthorizedRequest(req, EDGE_FUNCTION_SECRET, SERVICE_ROLE_KEY)) {
    return json({ error: 'unauthorized' }, 401);
  }
  if (!STRIPE_SECRET_KEY || !stripe) return json({ error: 'stripe_not_configured' }, 503);

  try {
    const body = await req.json().catch(() => ({}));
    const bookingId = typeof body.booking_id === 'string' ? body.booking_id : null;
    if (bookingId) {
      if (!isUuid(bookingId)) return json({ error: 'invalid_booking_id' }, 400);
      const result = await releaseBookingWithDeps({ db, stripe }, bookingId);
      return json(result.body, result.status);
    }

    const { data: completed, error } = await db.rpc('payout_release_queue', { p_limit: 50 });
    if (error) {
      await captureEdgeException('payment-release', error, { extra: { stage: 'payout_release_queue' } });
      return json({ error: 'release_queue_failed' }, 500);
    }

    const results = await Promise.all(
      ((completed ?? []) as { booking_id: string }[]).map(async ({ booking_id }) => {
        try {
          return await releaseBookingWithDeps({ db, stripe }, booking_id);
        } catch (bookingErr) {
          await captureEdgeException('payment-release', bookingErr, {
            extra: { stage: 'batch_release_booking', booking_id },
          });
          return { status: 500, body: { error: 'internal_error', booking_id } };
        }
      }),
    );
    return json({
      scanned: completed?.length ?? 0,
      released: results.filter((result) => result.body.status === 'paid').length,
      processing: results.filter((result) => result.body.status === 'processing').length,
      skipped: results.filter((result) => result.status >= 400).length,
    });
  } catch (err) {
    console.error('[payment-release] unhandled error:', err instanceof Error ? err.message : err);
    await captureEdgeException('payment-release', err);
    return json({ error: 'internal_error' }, 500);
  }
});

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
