import { NextResponse } from 'next/server';
import { safeRouteError } from '@urban-assist/utils';
import { adminExportRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { getAuthErrorStatus, requireAdminRole } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { listAdminProviders, readProviderFilters } from '../../../../lib/admin-providers';
import { EXPORT_ROW_CAP, csvResponse } from '../../../../lib/csv-export';

export const dynamic = 'force-dynamic';

// Provider directory export (PR12): the same filtered list the /providers page
// shows (listAdminProviders enforces can_manage_providers itself; analyst is
// admitted here for reporting and gets the same columns).
export async function GET(request: Request) {
  try {
    const { db, user } = await requireAdminRole(['super_admin', 'ops_admin', 'analyst']);
    const rlRes = await adminExportRateLimit().limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const values = Object.fromEntries(new URL(request.url).searchParams.entries());
    const filters = readProviderFilters(values);
    const { providers } = await listAdminProviders(filters, EXPORT_ROW_CAP);

    const rows = [
      ['provider_id', 'full_name', 'email', 'kyc_status', 'is_online', 'is_blocked', 'rating_avg', 'training_incomplete'],
      ...providers.map((p) => [p.id, p.full_name, p.email, p.kyc_status, p.is_online, p.is_blocked, p.rating_avg, p.training_incomplete]),
    ];
    await logAdminAction(db, user, {
      action: 'EXPORT_PROVIDERS_CSV',
      entityType: 'provider',
      context: { filters, row_count: providers.length },
      request,
    });
    return csvResponse('providers.csv', rows);
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 403;
    const message = safeRouteError(error, 'export_failed');
    if (message === 'export_failed') console.error('[admin/providers/export] failed:', error);
    return NextResponse.json({ error: message }, { status });
  }
}
