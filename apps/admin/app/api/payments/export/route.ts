import { NextResponse } from 'next/server';
import { safeRouteError } from '@urban-assist/utils';
import { adminExportRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { getAuthErrorStatus, requireAdminRole } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { listAdminPayments, readPaymentFilters } from '../../../../lib/admin-payments';
import { EXPORT_ROW_CAP, csvResponse } from '../../../../lib/csv-export';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { db, user } = await requireAdminRole(['super_admin', 'finance_admin', 'analyst']);
    const rlRes = await adminExportRateLimit().limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const values = Object.fromEntries(new URL(request.url).searchParams.entries());
    const filters = readPaymentFilters(values);
    const { payments } = await listAdminPayments(db, filters, EXPORT_ROW_CAP);
    const rows = [
      ['payment_id', 'booking', 'booking_status', 'created_at', 'method', 'status', 'amount_pence', 'vat_pence', 'refunded_pence', 'customer', 'customer_email', 'provider', 'category', 'stripe_payment_intent_id'],
      ...payments.map((p) => [
        p.id, p.short_code, p.booking_status, p.created_at, p.method, p.display_status, p.amount_pence, p.vat_pence,
        p.refunded_pence, p.customer_name, p.customer_email, p.provider_name, p.category_name, p.stripe_payment_intent_id,
      ]),
    ];
    await logAdminAction(db, user, {
      action: 'EXPORT_PAYMENTS_CSV',
      entityType: 'payment',
      context: { filters, row_count: payments.length },
      request,
    });
    return csvResponse('payments.csv', rows);
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 403;
    const message = safeRouteError(error, 'export_failed');
    if (message === 'export_failed') console.error('[admin/payments/export] failed:', error);
    return NextResponse.json({ error: message }, { status });
  }
}
