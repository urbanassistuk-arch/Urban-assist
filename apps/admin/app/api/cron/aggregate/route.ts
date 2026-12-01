// Build-time guard: this route reads CRON_SECRET — never import from client code.
import 'server-only';
import { safeRouteError } from '@urban-assist/utils';
import { bearerMatches } from '@urban-assist/utils/bearer';
import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { createServiceRole } from '@urban-assist/db/server';
import { aggregateDashboardStats } from '../../../../lib/aggregate-dashboard-stats';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  return handleAggregation(req);
}

export async function POST(req: NextRequest) {
  return handleAggregation(req);
}

// Scheduler entrypoint only — authenticated by the shared CRON_SECRET. The admin
// Sync button no longer calls this; it uses the server action in (app)/actions.ts,
// which authenticates as an admin so no shared secret has to reach the browser.
async function handleAggregation(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'cron_not_configured' }, { status: 503 });
  }
  if (!bearerMatches(req.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const stats = await aggregateDashboardStats(createServiceRole());
    return NextResponse.json({ ok: true, stats });
  } catch (e: unknown) {
    console.error('[cron/aggregate] failed:', e);
    return NextResponse.json({ error: safeRouteError(e, 'aggregation_failed') }, { status: 500 });
  }
}
