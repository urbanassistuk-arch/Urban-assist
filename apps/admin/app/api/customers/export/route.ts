import { NextResponse } from 'next/server';
import { adminExportRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { orSearchTerm, safeRouteError } from '@urban-assist/utils';
import { getAuthErrorStatus, requireAdminRole } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { readCustomerListFilters } from '../../../../lib/admin-customer-filters';
import { csvResponse, fetchAllRows } from '../../../../lib/csv-export';

export const dynamic = 'force-dynamic';

// Customer directory export (PR12). Carries PII (email, phone): the roles are
// the ones that may manage customers, plus analyst for reporting.
export async function GET(request: Request) {
  try {
    const { db, user } = await requireAdminRole(['super_admin', 'support_agent', 'analyst']);
    const rlRes = await adminExportRateLimit().limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const values = Object.fromEntries(new URL(request.url).searchParams.entries());
    const filters = readCustomerListFilters(values);

    // Paged: one .limit(EXPORT_ROW_CAP) is silently capped at PostgREST max_rows (audit #8).
    const data = await fetchAllRows((from, to) => {
      let q = (db as any)
        .from('profiles')
        .select('id, full_name, email, phone, is_blocked, created_at, last_seen_at')
        .eq('role', 'customer')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      if (filters.q) {
        const safe = orSearchTerm(filters.q);
        q = q.or(`full_name.ilike.%${safe}%,email.ilike.%${safe}%`);
      }
      return q.range(from, to);
    });

    const rows = [
      ['customer_id', 'full_name', 'email', 'phone', 'is_blocked', 'created_at', 'last_seen_at'],
      ...((data ?? []) as any[]).map((c) => [c.id, c.full_name, c.email, c.phone, c.is_blocked, c.created_at, c.last_seen_at]),
    ];
    await logAdminAction(db, user, {
      action: 'EXPORT_CUSTOMERS_CSV',
      entityType: 'customer',
      context: { filters, row_count: rows.length - 1 },
      request,
    });
    return csvResponse('customers.csv', rows);
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 403;
    const message = safeRouteError(error, 'export_failed');
    if (message === 'export_failed') console.error('[admin/customers/export] failed:', error);
    return NextResponse.json({ error: message }, { status });
  }
}
