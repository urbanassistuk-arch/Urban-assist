export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
} as const;

const HEAD_HEADERS = {
  ...NO_CACHE_HEADERS,
  'Content-Length': '0',
} as const;

const GET_HEADERS = {
  ...NO_CACHE_HEADERS,
  'Content-Type': 'application/json',
} as const;

const OK_BODY = '{"status":"ok"}';

/**
 * HEAD /api/health
 * Ultra-fast reachability probe endpoint.
 * Zero database queries, zero session lookup, zero serialization overhead.
 */
export async function HEAD() {
  return new Response(null, {
    status: 200,
    headers: HEAD_HEADERS,
  });
}

/**
 * GET /api/health
 * Lightweight uptime and browser check endpoint.
 */
export async function GET() {
  return new Response(OK_BODY, {
    status: 200,
    headers: GET_HEADERS,
  });
}
