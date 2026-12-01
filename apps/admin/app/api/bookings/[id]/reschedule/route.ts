import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { getAuthErrorStatus, requireAdminPermission } from '../../../../../lib/admin-auth';
import { rescheduleBooking } from '../../../../../lib/admin-booking-ops';

export const dynamic = 'force-dynamic';

const Schema = z.object({
  scheduled_at: z.string().datetime({ offset: true }),
  reason: z.string().trim().min(3).max(500),
});

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  try {
    const { db, user } = await requireAdminPermission('can_manage_bookings');
    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = Schema.safeParse(json.body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const result = await rescheduleBooking(db, user, {
      bookingId: params.id,
      scheduledAt: parsed.data.scheduled_at,
      reason: parsed.data.reason,
      request: req,
    });
    if (!result.ok) {
      const error = safeRouteError(result.error, 'reschedule_failed');
      if (error === 'reschedule_failed') console.error('[admin/bookings/reschedule]', result.error);
      return NextResponse.json({ error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 500;
    if (status === 500) console.error('[admin/bookings/reschedule] failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'reschedule_failed') }, { status });
  }
}
