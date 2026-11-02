import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid } from '@urban-assist/utils';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { applyProviderJobEvent } from '@urban-assist/domain';
import { clampOccurredAt } from '@urban-assist/domain/job-status';
import { appendBookingStatus } from '@urban-assist/integrations/firebase';
import { otpPhoneRateLimit } from '@urban-assist/integrations/redis';

const Schema = z.object({
  status: z.enum(['on_the_way', 'arrived', 'in_progress', 'cancelled']),
  cancellation_reason: z.string().max(200).optional().nullable(),
  start_code: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
  // Offline outbox (PR6): a client-generated id makes a replayed event
  // idempotent, and occurred_at records when the provider actually swiped.
  client_event_id: z.string().uuid().optional(),
  occurred_at: z.string().datetime({ offset: true }).optional(),
});

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'status_update_failed';
}

function errorStatus(message: string): number {
  if (message === 'forbidden') return 403;
  if (message === 'booking_not_found') return 404;
  if (message === 'client_event_scope_mismatch') return 409;
  if (message === 'too_many_attempts') return 429;
  return 400;
}

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  const {
    data: { user },
  } = await (await getSupabaseServer()).auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  if (parsed.data.status === 'cancelled') {
    const reason = parsed.data.cancellation_reason?.trim() ?? '';
    if (reason.length < 3) {
      return NextResponse.json({ error: 'cancellation_reason_required' }, { status: 400 });
    }
  }
  if (parsed.data.status === 'in_progress') {
    if (!parsed.data.start_code) {
      return NextResponse.json({ error: 'start_code_required' }, { status: 400 });
    }
    // 4-digit start codes have 10k possibilities: bound guesses per
    // provider+job even when Upstash is unconfigured (memory fallback).
    const { success } = await otpPhoneRateLimit().limit(`job-start:${user.id}:${params.id}`);
    if (!success) return NextResponse.json({ error: 'too_many_attempts' }, { status: 429 });
  }

  try {
    const admin = createServiceRole();
    const occurredAt = clampOccurredAt(parsed.data.occurred_at);

    // One transaction reserves the event id, verifies the transition (and the
    // start code, inside the same transaction so a failure does not consume
    // it), and updates the booking. A replay of an already-applied id comes
    // back as { duplicate: true } with no side effects.
    const { booking, duplicate } = await applyProviderJobEvent(admin, {
      bookingId: params.id,
      providerId: user.id,
      status: parsed.data.status,
      cancellationReason: parsed.data.cancellation_reason,
      occurredAt,
      clientEventId: parsed.data.client_event_id ?? null,
      startCode: parsed.data.start_code ?? null,
    });

    if (!duplicate) {
      // Post-commit fan-out. The booking is already committed, so an audit or
      // notification failure must not turn a successful transition into an
      // error the outbox would retry (and dead-letter as unconfirmed).
      try {
        await appendBookingStatus({
          booking_id: booking.id,
          customer_id: booking.customer_id,
          provider_id: booking.provider_id,
          status: booking.status,
          actor_id: user.id,
          actor_role: 'provider',
          source: 'provider',
        });
      } catch (err) {
        console.error(
          '[jobs/status] appendBookingStatus failed',
          params.id,
          err instanceof Error ? err.message : err,
        );
      }
      if (booking.customer_id) {
        const { error: notifyError } = await admin.from('notifications').insert({
          profile_id: booking.customer_id,
          type: 'booking.status_changed',
          payload: { booking_id: params.id, status: parsed.data.status },
        });
        if (notifyError) {
          console.error('[jobs/status] notification insert failed', params.id, notifyError.message);
        }
      }
    }

    return NextResponse.json(duplicate ? { ...booking, duplicate: true } : booking);
  } catch (error: unknown) {
    const message = errorMessage(error);
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
