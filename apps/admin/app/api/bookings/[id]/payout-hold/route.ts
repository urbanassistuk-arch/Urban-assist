import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { getAuthErrorStatus, requireAdminPermission } from '../../../../../lib/admin-auth';
import { setPayoutHold } from '../../../../../lib/admin-booking-ops';

export const dynamic = 'force-dynamic';

const Schema = z.object({
  hold: z.boolean(),
  reason: z.string().trim().min(3).max(300),
});

// Manual payout hold / release (PR7). Until now only the Stripe webhook set
// holds; releasing one is a finance decision, hence can_manage_payments.
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  try {
    const { db, user } = await requireAdminPermission('can_manage_payments');
    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = Schema.safeParse(json.body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const result = await setPayoutHold(db, user, {
      bookingId: params.id,
      hold: parsed.data.hold,
      reason: parsed.data.reason,
      request: req,
    });
    if (!result.ok) {
      const error = safeRouteError(result.error, 'payout_hold_failed');
      if (error === 'payout_hold_failed') console.error('[admin/bookings/payout-hold]', result.error);
      return NextResponse.json({ error }, { status: result.status });
    }
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 500;
    if (status === 500) console.error('[admin/bookings/payout-hold] failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'payout_hold_failed') }, { status });
  }
}
