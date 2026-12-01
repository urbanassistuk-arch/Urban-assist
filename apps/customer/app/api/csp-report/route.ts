import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { cspReportRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { rateLimitKey } from '@urban-assist/utils';

export const runtime = 'nodejs';

// Collector for Content-Security-Policy-Report-Only violations.
//
// The policy shipped in report-only mode with the stated plan of "watch the reports, then
// enforce" — but with no report-uri/report-to the reports only ever reached individual
// browser consoles, so the data needed to promote the header could never be gathered.
//
// Deliberately unauthenticated: browsers send these without credentials, and the CSP is
// served on public pages. That makes it spammable, so nothing is persisted — entries are
// logged for aggregation by the platform log drain, with the payload trimmed to the fields
// that matter and capped in size.
// Real violation reports are a couple of hundred bytes. Size-capped before
// parsing (req.text ≤ 8KB, JSON.parse in try) so an unauthenticated caller
// cannot make the route materialise a large payload. Schema-less by nature:
// browsers own the report shape.
const MAX_BODY_BYTES = 8 * 1024;
const MAX_ENTRIES = 10;

export async function POST(req: NextRequest) {
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
    return new NextResponse(null, { status: 204 });
  }

  const rlRes = await cspReportRateLimit().limit(rateLimitKey(req.headers));
  if (!rlRes.success) return rateLimited(rlRes);

  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) {
    return new NextResponse(null, { status: 204 });
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 204 });
  }

  // Two wire formats exist: the legacy report-uri shape ({ "csp-report": {...} }) and the
  // Reporting API shape (an array of { type, body }). Normalise both, capping before the
  // map so a long array is never walked in full.
  const entries = Array.isArray(body)
    ? body.slice(0, MAX_ENTRIES).map((r: any) => r?.body).filter(Boolean)
    : [(body as any)?.['csp-report'] ?? body];

  for (const entry of entries) {
    if (typeof entry !== 'object' || entry === null) continue;
    const e = entry as Record<string, unknown>;
    // documentURL is the authenticated page the user was on — never logged.
    // blockedURL is reduced to its host: enough to identify the offender.
    console.warn(
      '[csp-report]',
      JSON.stringify({
        directive: str(e['effectiveDirective'] ?? e['effective-directive'] ?? e['violatedDirective']),
        blocked: host(str(e['blockedURL'] ?? e['blocked-uri'])),
        disposition: str(e['disposition']),
      }),
    );
  }

  // 204 so the browser never retries and never surfaces an error to the user.
  return new NextResponse(null, { status: 204 });
}

// Caps each field so a crafted report cannot flood the log drain.
function str(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  return v.slice(0, 300);
}

// Host only: a full blocked URL can carry query-string tokens.
function host(v: string | null): string | null {
  if (!v) return null;
  try {
    return new URL(v).host.slice(0, 300);
  } catch {
    return v.slice(0, 300);
  }
}
