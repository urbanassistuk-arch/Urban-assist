import { NextResponse } from 'next/server';
import { safeRouteError } from '@urban-assist/utils';
import { adminExportRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { getAuthErrorStatus, requireAdminRole } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { csvResponse, fetchAllRows } from '../../../../lib/csv-export';

export const dynamic = 'force-dynamic';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  try {
    const { db, user } = await requireAdminRole(['super_admin', 'finance_admin', 'analyst']);
    const rlRes = await adminExportRateLimit().limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const params = new URL(request.url).searchParams;
    const status = params.get('status')?.trim() || null;
    const from = params.get('from')?.trim() || null;
    const to = params.get('to')?.trim() || null;
    const provider = params.get('provider')?.trim() || null;
    if ((from && !DATE.test(from)) || (to && !DATE.test(to))) {
      return NextResponse.json({ error: 'invalid_date' }, { status: 400 });
    }

    // Paged: one .limit(EXPORT_ROW_CAP) is silently capped at PostgREST max_rows (audit #8).
    const data = await fetchAllRows((rangeFrom, rangeTo) => {
      let q = (db as any)
        .from('payouts')
        .select(
          'id, booking_id, provider_id, amount_pence, status, stripe_transfer_id, period_start, period_end, failure_reason, created_at, updated_at, provider:profiles!payouts_provider_id_fkey(full_name, email), booking:bookings!payouts_booking_id_fkey(short_code)',
        )
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      if (status) q = q.eq('status', status);
      if (provider) q = q.eq('provider_id', provider);
      if (from) q = q.gte('created_at', `${from}T00:00:00Z`);
      if (to) q = q.lt('created_at', `${to}T23:59:59.999Z`);
      return q.range(rangeFrom, rangeTo);
    });

    const rows = [
      ['payout_id', 'booking', 'provider', 'provider_email', 'amount_pence', 'status', 'stripe_transfer_id', 'period_start', 'period_end', 'failure_reason', 'created_at', 'updated_at'],
      ...((data ?? []) as any[]).map((p) => [
        p.id, p.booking?.short_code, p.provider?.full_name, p.provider?.email, p.amount_pence, p.status, p.stripe_transfer_id,
        p.period_start, p.period_end, p.failure_reason, p.created_at, p.updated_at,
      ]),
    ];
    await logAdminAction(db, user, {
      action: 'EXPORT_PAYOUTS_CSV',
      entityType: 'payout',
      context: { filters: { status, from, to, provider }, row_count: rows.length - 1 },
      request,
    });
    return csvResponse('payouts.csv', rows);
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 403;
    const message = safeRouteError(error, 'export_failed');
    if (message === 'export_failed') console.error('[admin/payouts/export] failed:', error);
    return NextResponse.json({ error: message }, { status });
  }
}
