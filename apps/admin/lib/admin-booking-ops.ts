import { settleCancelledBookingMoney } from '@urban-assist/domain/bookings';
import { appendBookingStatus } from '@urban-assist/integrations/firebase';
import { logAdminAction } from './admin-audit';

// Admin booking operations (PR7, module 7): status override, reschedule,
// payout hold. In TypeScript rather than SQL because every status change must
// also reach the Firestore status mirror (appendBookingStatus), which the
// apps' live screens read. Each write: guarded update, booking_status_logs
// row, customer (and provider) notification, audit row.

export type BookingStatus =
  | 'pending_match'
  | 'assigned'
  | 'on_the_way'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'unmatched'
  | 'disputed';

/** to_status → from_statuses an admin may override from. Nothing else is allowed. */
export const ADMIN_STATUS_TRANSITIONS: Record<string, readonly BookingStatus[]> = {
  cancelled: ['pending_match', 'unmatched', 'assigned', 'on_the_way', 'arrived', 'in_progress', 'disputed'],
  completed: ['arrived', 'in_progress', 'disputed'],
  disputed: ['completed'],
};

export const ADMIN_OVERRIDE_TARGETS = Object.keys(ADMIN_STATUS_TRANSITIONS) as Array<keyof typeof ADMIN_STATUS_TRANSITIONS>;

/** Pure: may an admin move a booking from `from` to `to`? */
export function canAdminTransition(from: string, to: string): boolean {
  return (ADMIN_STATUS_TRANSITIONS[to] ?? []).includes(from as BookingStatus);
}

export const RESCHEDULABLE_BY_ADMIN: readonly BookingStatus[] = ['pending_match', 'unmatched', 'assigned'];

type Db = any;
type Actor = { id: string };
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; status: number };

async function loadBooking(db: Db, bookingId: string) {
  const { data, error } = await db
    .from('bookings')
    .select('id, status, customer_id, provider_id, scheduled_at, short_code')
    .eq('id', bookingId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as {
    id: string;
    status: BookingStatus;
    customer_id: string;
    provider_id: string | null;
    scheduled_at: string;
    short_code: string;
  } | null;
}

export async function setBookingStatus(
  db: Db,
  actor: Actor,
  input: {
    bookingId: string;
    to: string;
    reason: string;
    request?: Request | null;
    /**
     * Cancelling refunds the customer in full by default (owner decision, audit #6).
     * Only issueRefund passes false: its deliberate (possibly partial) refund + cancel
     * must never be topped up to a full refund.
     */
    settleMoney?: boolean;
  },
): Promise<Result<{ from: BookingStatus; to: BookingStatus; refundError?: string }>> {
  const booking = await loadBooking(db, input.bookingId);
  if (!booking) return { ok: false, error: 'booking_not_found', status: 404 };
  if (!canAdminTransition(booking.status, input.to)) {
    return { ok: false, error: `cannot_move_${booking.status}_to_${input.to}`, status: 409 };
  }
  const to = input.to as BookingStatus;
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status: to };
  if (to === 'cancelled') {
    patch.cancelled_at = now;
    patch.cancellation_reason = `admin: ${input.reason}`;
    // Money settled by hand (issueRefund): mark it so re-entry never tops it up.
    if (input.settleMoney === false) patch.cancel_refund_manual = true;
  }
  if (to === 'completed') patch.completed_at = now;

  // Guarded on the status we read: a concurrent provider/customer change
  // makes this 0 rows instead of silently overwriting it.
  const { data: updated, error } = await db
    .from('bookings')
    .update(patch)
    .eq('id', booking.id)
    .eq('status', booking.status)
    .select('id');
  if (error) return { ok: false, error: error.message, status: 400 };
  if (!updated?.length) return { ok: false, error: 'status_changed_concurrently', status: 409 };

  let refundError: string | undefined;
  let settlement: unknown = null;
  if (to === 'cancelled') {
    // Withdraw outstanding offers so providers stop seeing the job (same as cancelBooking).
    await db.from('booking_offers').delete().eq('booking_id', booking.id);
    if (input.settleMoney !== false) {
      // Card refunded / unpaid intent cancelled / wallet credit returned. Idempotent:
      // re-cancelling is not possible, but the settle can be re-run by the customer's
      // retry or the webhook. A failure is surfaced to the admin, not swallowed.
      try {
        settlement = await settleCancelledBookingMoney(db, booking.id);
      } catch (err) {
        refundError = err instanceof Error ? err.message : String(err);
      }
    }
  }

  await db.from('booking_status_logs').insert({
    booking_id: booking.id,
    from_status: booking.status,
    to_status: to,
    provider_id: booking.provider_id,
    action_type: 'ADMIN_STATUS_OVERRIDE',
    reason: input.reason,
    strategy: 'manual_admin',
    admin_user_id: actor.id,
    context: {},
  });

  const recipients = [booking.customer_id, booking.provider_id].filter(Boolean) as string[];
  await db.from('notifications').insert(
    recipients.map((profile_id) => ({
      profile_id,
      type: 'booking.status_changed',
      payload: { booking_id: booking.id, status: to, reason: input.reason, by: 'support' },
    })),
  );

  await appendBookingStatus({
    booking_id: booking.id,
    customer_id: booking.customer_id,
    provider_id: booking.provider_id,
    status: to,
    actor_id: actor.id,
    actor_role: 'admin',
    source: 'support',
  });

  await logAdminAction(db, actor, {
    action: 'BOOKING_STATUS_OVERRIDE',
    entityType: 'booking',
    entityId: booking.id,
    context: { from: booking.status, to, reason: input.reason, settlement, refund_error: refundError ?? null },
    request: input.request ?? null,
  });
  return { ok: true, from: booking.status, to, ...(refundError ? { refundError } : {}) };
}

export async function rescheduleBooking(
  db: Db,
  actor: Actor,
  input: { bookingId: string; scheduledAt: string; reason: string; request?: Request | null },
): Promise<Result<{ from: string; to: string }>> {
  const booking = await loadBooking(db, input.bookingId);
  if (!booking) return { ok: false, error: 'booking_not_found', status: 404 };
  if (!RESCHEDULABLE_BY_ADMIN.includes(booking.status)) {
    return { ok: false, error: `cannot_reschedule_${booking.status}`, status: 409 };
  }
  const when = new Date(input.scheduledAt);
  if (!Number.isFinite(when.getTime())) return { ok: false, error: 'invalid_scheduled_at', status: 400 };
  if (when.getTime() < Date.now() + 15 * 60_000) return { ok: false, error: 'scheduled_at_in_past', status: 400 };

  // ends_at follows via the bookings trigger (202608080003); the provider
  // overlap exclusion raises 23P01 when the new slot collides.
  const { data: updated, error } = await db
    .from('bookings')
    .update({ scheduled_at: when.toISOString() })
    .eq('id', booking.id)
    .eq('status', booking.status)
    .select('id');
  if (error) {
    if (error.code === '23P01') return { ok: false, error: 'provider_unavailable_at_that_time', status: 409 };
    return { ok: false, error: error.message, status: 400 };
  }
  if (!updated?.length) return { ok: false, error: 'status_changed_concurrently', status: 409 };

  await db.from('booking_status_logs').insert({
    booking_id: booking.id,
    from_status: booking.status,
    to_status: booking.status,
    provider_id: booking.provider_id,
    action_type: 'ADMIN_RESCHEDULE',
    reason: input.reason,
    strategy: 'manual_admin',
    admin_user_id: actor.id,
    context: { from_scheduled_at: booking.scheduled_at, to_scheduled_at: when.toISOString() },
  });
  const recipients = [booking.customer_id, booking.provider_id].filter(Boolean) as string[];
  await db.from('notifications').insert(
    recipients.map((profile_id) => ({
      profile_id,
      type: 'booking.rescheduled',
      payload: { booking_id: booking.id, scheduled_at: when.toISOString(), reason: input.reason },
    })),
  );
  await logAdminAction(db, actor, {
    action: 'BOOKING_RESCHEDULE',
    entityType: 'booking',
    entityId: booking.id,
    context: { from: booking.scheduled_at, to: when.toISOString(), reason: input.reason },
    request: input.request ?? null,
  });
  return { ok: true, from: booking.scheduled_at, to: when.toISOString() };
}

export async function setPayoutHold(
  db: Db,
  actor: Actor,
  input: { bookingId: string; hold: boolean; reason: string; request?: Request | null },
): Promise<Result> {
  const booking = await loadBooking(db, input.bookingId);
  if (!booking) return { ok: false, error: 'booking_not_found', status: 404 };
  const { error } = input.hold
    ? await db.rpc('set_booking_payout_hold', { p_booking_id: booking.id, p_reason: `admin: ${input.reason}` })
    : await db.rpc('clear_booking_payout_hold', { p_booking_id: booking.id, p_reason: `admin: ${input.reason}` });
  if (error) return { ok: false, error: error.message, status: 400 };
  await logAdminAction(db, actor, {
    action: input.hold ? 'PAYOUT_HOLD_SET' : 'PAYOUT_HOLD_CLEAR',
    entityType: 'booking',
    entityId: booking.id,
    context: { reason: input.reason },
    request: input.request ?? null,
  });
  return { ok: true };
}
