import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { adminActionRateLimit, rateLimited } from '@urban-assist/integrations/redis';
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
    const rlRes = await adminActionRateLimit('refund', 20, '15 m').limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = Schema.safeParse(json.body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const result = await issueRefund(db, user, {
      bookingId: params.id,
      amountPence: parsed.data.amount_pence ?? null,
      reason: parsed.data.reason,
      cancelBooking: parsed.data.cancel_booking,
      request: req,
    });
    if (!result.ok) {
      const error = safeRouteError(result.error, 'refund_failed');
      if (error === 'refund_failed') console.error('[admin/payments/refund]', result.error);
      return NextResponse.json({ error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 500;
    if (status === 500) console.error('[admin/payments/refund] failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'refund_failed') }, { status });
  }
}
