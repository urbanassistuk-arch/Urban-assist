import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { getAuthErrorStatus, requireAdminPermission } from '../../../../../lib/admin-auth';
import { ADMIN_OVERRIDE_TARGETS, setBookingStatus } from '../../../../../lib/admin-booking-ops';

export const dynamic = 'force-dynamic';

const Schema = z.object({
  status: z.enum(ADMIN_OVERRIDE_TARGETS as [string, ...string[]]),
  reason: z.string().trim().min(3).max(500),
});

// Manual status override (PR7, module 7). The transition table in
// admin-booking-ops decides what is legal; the response names the refusal.
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  try {
    const { db, user } = await requireAdminPermission('can_manage_bookings');
    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = Schema.safeParse(json.body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const result = await setBookingStatus(db, user, {
      bookingId: params.id,
      to: parsed.data.status,
      reason: parsed.data.reason,
      request: req,
    });
    if (!result.ok) {
      const error = safeRouteError(result.error, 'booking_status_failed');
      if (error === 'booking_status_failed') console.error('[admin/bookings/status]', result.error);
      return NextResponse.json({ error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 500;
    if (status === 500) console.error('[admin/bookings/status] failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'status_update_failed') }, { status });
  }
}
