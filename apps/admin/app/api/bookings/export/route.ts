import { NextResponse } from 'next/server';
import { safeRouteError } from '@urban-assist/utils';
import { adminExportRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { getAuthErrorStatus, requireAdminRole } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { listAdminBookings, readBookingFilters } from '../../../../lib/admin-bookings';
import { EXPORT_ROW_CAP, csvResponse } from '../../../../lib/csv-export';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { db, user } = await requireAdminRole([
      'super_admin',
      'ops_admin',
      'finance_admin',
      'analyst',
    ]);
    const rlRes = await adminExportRateLimit().limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const values = Object.fromEntries(new URL(request.url).searchParams.entries());
    const filters = readBookingFilters(values);
    const { bookings } = await listAdminBookings(db as any, filters, EXPORT_ROW_CAP);
    const rows = [
      [
        'booking_id',
        'short_code',
        'status',
        'scheduled_at',
        'category',
        'postcode',
        'customer',
        'customer_email',
        'provider',
        'total_pence',
      ],
      ...bookings.map((booking) => [
        booking.id,
        booking.short_code,
        booking.status,
        booking.scheduled_at,
        booking.category_name,
        booking.postcode,
        booking.customer_name,
        booking.customer_email,
        booking.provider_name,
        booking.total_pence,
      ]),
    ];
    await logAdminAction(db, user, {
      action: 'EXPORT_BOOKINGS_CSV',
      entityType: 'booking',
      context: { filters, row_count: bookings.length },
      request,
    });

    return csvResponse('bookings.csv', rows);
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 403;
    const message = safeRouteError(error, 'export_failed');
    if (message === 'export_failed') console.error('[admin/bookings/export] failed:', error);
    return NextResponse.json({ error: message }, { status });
  }
}
