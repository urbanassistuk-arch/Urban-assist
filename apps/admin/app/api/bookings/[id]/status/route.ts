import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid } from '@urban-assist/utils';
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
    const parsed = Schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const result = await setBookingStatus(db, user, {
      bookingId: params.id,
      to: parsed.data.status,
      reason: parsed.data.reason,
      request: req,
    });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result);
  } catch (error: any) {
    const status = getAuthErrorStatus(error) ?? 500;
    return NextResponse.json({ error: error?.message ?? 'status_update_failed' }, { status });
  }
}
