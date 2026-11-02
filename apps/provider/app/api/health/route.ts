export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
  'Content-Type': 'application/json',
} as const;

/**
 * GET /api/health — reachability probe for lib/reachability.ts.
 * Zero database queries, zero session lookup, zero PII.
 *
 * ponytail: no explicit HEAD export. Next.js answers HEAD from this handler
 * (headers, no body), and the route-surface security spec forbids explicit
 * HEAD/OPTIONS handlers because its probes never exercise them.
 */
export async function GET() {
  return new Response('{"status":"ok"}', { status: 200, headers: HEADERS });
}
