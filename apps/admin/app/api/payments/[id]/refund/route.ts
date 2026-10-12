import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid } from '@urban-assist/utils';
import { getAuthErrorStatus, requireAdminPermission } from '../../../../../lib/admin-auth';
import { issueRefund } from '../../../../../lib/admin-refunds';

export const dynamic = 'force-dynamic';

// Refund from the booking page (PR7): [id] is the BOOKING id — the refund
// targets its latest card payment, exactly as the ticket action does.
const Schema = z.object({
  amount_pence: z.number().int().positive().optional().nullable(),
  reason: z.string().trim().min(1).max(300),
  cancel_booking: z.boolean().optional(),
});

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  try {
    const { db, user } = await requireAdminPermission('can_manage_payments');
    const parsed = Schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const result = await issueRefund(db, user, {
      bookingId: params.id,
      amountPence: parsed.data.amount_pence ?? null,
      reason: parsed.data.reason,
      cancelBooking: parsed.data.cancel_booking,
      request: req,
    });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result);
  } catch (error: any) {
    const status = getAuthErrorStatus(error) ?? 500;
    return NextResponse.json({ error: error?.message ?? 'refund_failed' }, { status });
  }
}
