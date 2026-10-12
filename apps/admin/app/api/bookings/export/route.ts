import { NextResponse } from 'next/server';
import { getAuthErrorStatus, requireAdminRole } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { listAdminBookings, readBookingFilters } from '../../../../lib/admin-bookings';

export const dynamic = 'force-dynamic';

function csvCell(value: unknown) {
  let text = value == null ? '' : String(value);
  if (/^[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export async function GET(request: Request) {
  try {
    const { db, user } = await requireAdminRole([
      'super_admin',
      'ops_admin',
      'finance_admin',
      'analyst',
    ]);
    const values = Object.fromEntries(new URL(request.url).searchParams.entries());
    const filters = readBookingFilters(values);
    const { bookings } = await listAdminBookings(db as any, filters, 10_000);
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
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');

    await logAdminAction(db, user, {
      action: 'EXPORT_BOOKINGS_CSV',
      entityType: 'booking',
      context: { filters, row_count: bookings.length },
      request,
    });

    return new NextResponse(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="bookings.csv"',
        'cache-control': 'no-store',
      },
    });
  } catch (error: any) {
    const status = getAuthErrorStatus(error) ?? 403;
    return NextResponse.json({ error: error?.message ?? 'export_failed' }, { status });
  }
}
