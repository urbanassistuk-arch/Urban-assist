// Dispatches durable notifications created in Postgres to registered FCM devices.
// Invoke from a trusted scheduler with Authorization: Bearer EDGE_FUNCTION_SECRET.

// @ts-expect-error Deno globals
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
// @ts-expect-error Deno remote import
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { captureEdgeException, timedFetch } from '../_shared/sentry.ts';
import {
  getAccessToken,
  runNotificationBatch,
  type ServiceAccount,
} from './dispatch.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const EDGE_FUNCTION_SECRET = Deno.env.get('EDGE_FUNCTION_SECRET') ?? '';
const FIREBASE_SERVICE_ACCOUNT_JSON = Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON') ?? '';

const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
  global: { fetch: timedFetch(15_000) },
});

serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!isAuthorized(req)) return json({ error: 'unauthorized' }, 401);

  try {
    const sa = getServiceAccount();
    if (!sa) return json({ error: 'fcm_not_configured' }, 503);

    let accessToken: string;
    try {
      accessToken = await getAccessToken(sa);
    } catch (err) {
      await captureEdgeException('notification-dispatch', err, { extra: { stage: 'fcm_oauth' } });
      return json({ error: err instanceof Error ? err.message : 'fcm_oauth_failed' }, 502);
    }

    const result = await runNotificationBatch(db, sa, accessToken);
    return json(result.body, result.status);
  } catch (err) {
    console.error('[notification-dispatch] unhandled error:', err instanceof Error ? err.message : err);
    await captureEdgeException('notification-dispatch', err);
    return json({ error: 'internal_error' }, 500);
  }
});

function getServiceAccount(): ServiceAccount | null {
  if (!FIREBASE_SERVICE_ACCOUNT_JSON) return null;
  try {
    const sa = JSON.parse(FIREBASE_SERVICE_ACCOUNT_JSON);
    sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
    return sa;
  } catch {
    return null;
  }
}

// Constant-time string compare: no early exit on first mismatch, so a remote
// timing side-channel cannot guess the secret byte-by-byte.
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
  // Service-role-as-bearer kept for manual/legacy invocation; both branches
  // compare in constant time.
  return Boolean(
    (EDGE_FUNCTION_SECRET &&
      (timingSafeEqual(secret, EDGE_FUNCTION_SECRET) ||
        timingSafeEqual(bearer, EDGE_FUNCTION_SECRET))) ||
      (SERVICE_ROLE_KEY && timingSafeEqual(bearer, SERVICE_ROLE_KEY)),
  );
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
