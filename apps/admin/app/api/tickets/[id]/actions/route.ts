import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminPermission } from '../../../../../lib/admin-auth';
import { logAdminAction } from '../../../../../lib/admin-audit';
import { permissionsFromRoles } from '../../../../../lib/admin-policy';
import { issueRefund } from '../../../../../lib/admin-refunds';
import { addTicketMessage } from '../../../../../lib/admin-tickets';
import { WALLET_GRANT_MAX_PENCE } from '../../../../../lib/admin-wallet';
import { extractErrorMessage, isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { adminActionRateLimit, rateLimited } from '@urban-assist/integrations/redis';

export const dynamic = 'force-dynamic';

const ActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('refund'),
    /** Omit or null = full remaining balance. */
    amount_pence: z.number().int().positive().optional().nullable(),
    reason: z.string().trim().min(1).max(300),
    /** Defaults to true when refund consumes the full remaining balance. */
    cancel_booking: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('credit'),
    amount_pence: z.number().int().positive().max(WALLET_GRANT_MAX_PENCE),
    reason: z.string().trim().min(1).max(300),
  }),
  z.object({
    action: z.literal('penalize'),
    reason: z.string().optional(),
  }),
  z.object({
    action: z.literal('note'),
    content: z.string().trim().min(1).max(4000),
  }),
  // Customer-visible reply (PR9): stored as a ticket message, pushed as an
  // in-app notification, stamps first_response_at.
  z.object({
    action: z.literal('reply'),
    content: z.string().trim().min(1).max(4000),
  }),
]);

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'ticket_not_found' }, { status: 404 });
  try {
    const { db: admin, user, roles } = await requireAdminPermission('can_manage_tickets');
    const rlRes = await adminActionRateLimit('ticket-action', 30, '15 m').limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);

    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = ActionSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const body = parsed.data;
    const { data: ticket, error: ticketErr } = await admin
      .from('support_tickets')
      .select('*, bookings(*)')
      .eq('id', params.id)
      .single();

    if (ticketErr || !ticket) {
      return NextResponse.json({ error: 'ticket_not_found' }, { status: 404 });
    }

    const booking = ticket.bookings;

    if (body.action === 'refund') {
      // Moving the ticket page to the service-role client made `payments` visible to
      // every ticket role, which is what used to hide this button from support agents.
      // Refunds move real money, so gate them on the payments permission explicitly
      // rather than leaning on a read that no longer fails.
      if (!permissionsFromRoles(roles).can_manage_payments) {
        return NextResponse.json({ error: 'forbidden' }, { status: 403 });
      }
      if (!booking) {
        return NextResponse.json({ error: 'no_booking_attached' }, { status: 400 });
      }

      // One refund path for tickets and the booking page (PR7): Stripe truth
      // for what is left, idempotency key, refunds ledger row,
      // payments.refunded_pence, audited cancel through the status override.
      const refund = await issueRefund(admin, user, {
        bookingId: booking.id,
        amountPence: body.amount_pence ?? null,
        reason: body.reason,
        ticketId: ticket.id,
        cancelBooking: body.cancel_booking,
        request: req,
      });
      if (!refund.ok) {
        const error = safeRouteError(refund.error, 'refund_failed');
        if (error === 'refund_failed') console.error('[admin/tickets/actions/refund]', refund.error);
        return NextResponse.json({ error }, { status: refund.status });
      }

      // Ticket timeline entry (the detail page merges analytics_events).
      await admin.from('analytics_events').insert({
        profile_id: ticket.raised_by,
        type: 'ticket_refund',
        payload: {
          ticket_id: ticket.id,
          booking_id: booking.id,
          payment_id: refund.paymentId,
          amount_pence: refund.amountPence,
          reason: body.reason,
          full: refund.full,
          cancelled: refund.cancelled,
        },
      });

      return NextResponse.json({
        ok: true,
        amount_pence: refund.amountPence,
        full: refund.full,
        cancelled: refund.cancelled,
      });
    }

    if (body.action === 'credit') {
      // Aikido 1.3: wallet credit is money, so it needs the same gate as refunds above.
      if (!permissionsFromRoles(roles).can_manage_payments) {
        return NextResponse.json({ error: 'forbidden' }, { status: 403 });
      }
      await (admin as any).from('wallet_ledger').insert({
        profile_id: ticket.raised_by,
        booking_id: booking?.id ?? null,
        amount_pence: body.amount_pence,
        reason: 'admin_goodwill',
      });

      // The customer has no other way to learn a credit landed.
      await admin.from('notifications').insert({
        profile_id: ticket.raised_by,
        type: 'wallet_credit',
        payload: {
          amount_pence: body.amount_pence,
          reason: body.reason,
          ticket_id: ticket.id,
        },
      });

      await admin.from('analytics_events').insert({
        profile_id: ticket.raised_by,
        type: 'ticket_credit',
        payload: {
          ticket_id: ticket.id,
          booking_id: booking?.id || null,
          amount_pence: body.amount_pence,
          reason: body.reason,
        },
      });

      await logAdminAction(admin, user, {
        action: 'WALLET_GRANT',
        entityType: 'customer',
        entityId: ticket.raised_by,
        context: {
          ticket_id: ticket.id,
          amount_pence: body.amount_pence,
          reason: body.reason,
        },
        request: req,
      });

      return NextResponse.json({ ok: true });
    }

    if (body.action === 'penalize') {
      if (!booking || !booking.provider_id) {
        return NextResponse.json({ error: 'no_provider_to_penalize' }, { status: 400 });
      }

      // Penalty must land somewhere ops actually looks: the provider detail page
      // reads provider_admin_notes. Analytics alone made this action decorative.
      // ponytail: no strikes engine — ratings warn/restrict is the enforcement path.
      await (admin as any).from('provider_admin_notes').insert({
        provider_id: booking.provider_id,
        admin_user_id: user.id,
        note: `PENALTY — ${body.reason || 'No-show / Dispute resolution'} (ticket ${ticket.id.slice(0, 8)})`,
      });

      await admin.from('analytics_events').insert({
        profile_id: booking.provider_id,
        type: 'provider_penalty',
        payload: {
          ticket_id: ticket.id,
          booking_id: booking.id,
          reason: body.reason || 'No-show / Dispute resolution',
          penalized_by: user.id,
        },
      });

      await logAdminAction(admin, user, {
        action: 'PENALIZE_PROVIDER',
        entityType: 'provider',
        entityId: booking.provider_id,
        context: { ticket_id: ticket.id, reason: body.reason },
        request: req,
      });

      return NextResponse.json({ ok: true });
    }

    if (body.action === 'note' || body.action === 'reply') {
      // Notes used to be analytics_events rows; both kinds now live in
      // support_ticket_messages (PR9), which the timeline reads.
      const r = await addTicketMessage(admin, user, {
        ticketId: ticket.id,
        kind: body.action,
        body: body.content,
        request: req,
      });
      if (!r.ok) {
        const error = safeRouteError(r.error, 'ticket_action_failed');
        if (error === 'ticket_action_failed') console.error('[admin/tickets/actions]', r.error);
        return NextResponse.json({ error }, { status: r.status });
      }
      return NextResponse.json({ ok: true, messageId: r.id });
    }

    return NextResponse.json({ error: 'invalid_action' }, { status: 400 });
  } catch (e: unknown) {
    const raw = extractErrorMessage(e).trim();
    const status =
      raw === 'unauthorized' || raw === 'mfa_required'
        ? 401
        : raw === 'forbidden'
          ? 403
          : 500;
    if (status === 500) console.error('[admin/tickets/actions] failed:', e);
    return NextResponse.json({ error: safeRouteError(e, 'ticket_action_failed') }, { status });
  }
}
