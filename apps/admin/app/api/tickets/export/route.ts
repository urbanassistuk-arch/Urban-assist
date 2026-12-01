import { NextResponse } from 'next/server';
import { safeRouteError } from '@urban-assist/utils';
import { adminExportRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { getAuthErrorStatus, requireAdminRole } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { exportTicketRows, readTicketFilters } from '../../../../lib/admin-tickets';
import { EXPORT_ROW_CAP, csvResponse } from '../../../../lib/csv-export';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { db, user } = await requireAdminRole(['super_admin', 'support_agent', 'analyst']);
    const rlRes = await adminExportRateLimit().limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const values = Object.fromEntries(new URL(request.url).searchParams.entries());
    const filters = readTicketFilters(values);
    const tickets = await exportTicketRows(db, user.id, filters, EXPORT_ROW_CAP);

    const rows = [
      ['ticket_id', 'created_at', 'status', 'priority', 'due_at', 'first_response_at', 'resolved_at', 'category', 'customer', 'customer_email', 'assignee', 'booking_id', 'description'],
      ...tickets.map((t) => [
        t.id, t.created_at, t.status, t.priority, t.due_at, t.first_response_at, t.resolved_at, t.category,
        t.customer_name, t.customer_email, t.assignee_name, t.booking_id, t.description,
      ]),
    ];
    await logAdminAction(db, user, {
      action: 'EXPORT_TICKETS_CSV',
      entityType: 'support_ticket',
      context: { filters, row_count: tickets.length },
      request,
    });
    return csvResponse('tickets.csv', rows);
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 403;
    const message = safeRouteError(error, 'export_failed');
    if (message === 'export_failed') console.error('[admin/tickets/export] failed:', error);
    return NextResponse.json({ error: message }, { status });
  }
}
