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
    const from = params.get('from')?.trim() || null;
    const to = params.get('to')?.trim() || null;
    if ((from && !DATE.test(from)) || (to && !DATE.test(to))) {
      return NextResponse.json({ error: 'invalid_date' }, { status: 400 });
    }

    // Paged: one .limit(EXPORT_ROW_CAP) is silently capped at PostgREST max_rows (audit #8).
    const data = await fetchAllRows((rangeFrom, rangeTo) => {
      let q = (db as any)
        .from('refunds')
        .select(
          'id, booking_id, payment_id, amount_pence, reason, stripe_refund_id, ticket_id, actor_user_id, source, created_at, booking:bookings!refunds_booking_id_fkey(short_code, customer_id), actor:profiles!refunds_actor_user_id_fkey(full_name)',
        )
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      if (from) q = q.gte('created_at', `${from}T00:00:00Z`);
      if (to) q = q.lt('created_at', `${to}T23:59:59.999Z`);
      return q.range(rangeFrom, rangeTo);
    });

    const rows = [
      ['refund_id', 'booking', 'payment_id', 'amount_pence', 'reason', 'stripe_refund_id', 'ticket_id', 'actor', 'source', 'created_at'],
      ...((data ?? []) as any[]).map((r) => [
        r.id, r.booking?.short_code, r.payment_id, r.amount_pence, r.reason, r.stripe_refund_id, r.ticket_id,
        r.actor?.full_name ?? r.actor_user_id, r.source, r.created_at,
      ]),
    ];
    await logAdminAction(db, user, {
      action: 'EXPORT_REFUNDS_CSV',
      entityType: 'refund',
      context: { filters: { from, to }, row_count: rows.length - 1 },
      request,
    });
    return csvResponse('refunds.csv', rows);
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 403;
    const message = safeRouteError(error, 'export_failed');
    if (message === 'export_failed') console.error('[admin/refunds/export] failed:', error);
    return NextResponse.json({ error: message }, { status });
  }
}
