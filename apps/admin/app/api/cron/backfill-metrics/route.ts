// Build-time guard: this route reads CRON_SECRET — never import from client code.
import 'server-only';
import { safeRouteError } from '@urban-assist/utils';
import { bearerMatches } from '@urban-assist/utils/bearer';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createServiceRole } from '@urban-assist/db/server';

export const dynamic = 'force-dynamic';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 400;

// One-off history backfill (PR12): GET /api/cron/backfill-metrics?from=YYYY-MM-DD&to=YYYY-MM-DD
// with Authorization: Bearer CRON_SECRET. Idempotent (compute_daily_metrics
// upserts). No admin actor is available on a cron call, so this is logged to
// stdout rather than the admin audit; the daily rows themselves carry
// computed_at.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: 'cron_not_configured' }, { status: 503 });
  if (!bearerMatches(req.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const from = req.nextUrl.searchParams.get('from') ?? '';
  const to = req.nextUrl.searchParams.get('to') ?? from;
  if (!DATE.test(from) || !DATE.test(to)) return NextResponse.json({ error: 'invalid_date' }, { status: 400 });
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!(start <= end)) return NextResponse.json({ error: 'from_after_to' }, { status: 400 });
  const days = Math.round((end - start) / 86_400_000) + 1;
  if (days > MAX_DAYS) return NextResponse.json({ error: `max_${MAX_DAYS}_days` }, { status: 400 });

  const db = createServiceRole() as any;
  let computed = 0;
  for (let i = 0; i < days; i++) {
    const day = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    const { error } = await db.rpc('compute_daily_metrics', { p_day: day });
    if (error) {
      console.error('[backfill-metrics] failed', day, error.message);
      return NextResponse.json({ error: safeRouteError(error, 'backfill_failed'), day, computed }, { status: 500 });
    }
    computed += 1;
  }
  console.info('[backfill-metrics] computed', { from, to, computed });
  return NextResponse.json({ ok: true, from, to, computed });
}
