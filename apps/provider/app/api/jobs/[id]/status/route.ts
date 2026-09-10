import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid } from '@urban-assist/utils';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { updateJobStatus } from '@urban-assist/domain';
import { clampOccurredAt } from '@urban-assist/domain/job-status';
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

/** What the duplicate path returns — the columns the job screen merges into state. */
const BOOKING_COLUMNS =
  'id, status, customer_id, provider_id, arrived_at, started_at, completed_at, cancelled_at, cancellation_reason, completion_report';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'status_update_failed';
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

  try {
    const admin = createServiceRole();
    const eventId = parsed.data.client_event_id;

    // Already applied (a replay racing a retry, a second tab): answer with the
    // current row and do nothing. The claim is written only after a successful
    // update, so a failed attempt never poisons its id.
    if (eventId) {
      const { data: seen } = await admin
        .from('provider_job_events')
        .select('client_event_id')
        .eq('client_event_id', eventId)
        .maybeSingle();
      if (seen) {
        const { data: current } = await admin
          .from('bookings')
          .select(BOOKING_COLUMNS)
          .eq('id', params.id)
          .eq('provider_id', user.id)
          .maybeSingle();
        if (!current) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
        return NextResponse.json({ ...current, duplicate: true });
      }
    }

    if (parsed.data.status === 'cancelled') {
      const reason = parsed.data.cancellation_reason?.trim() ?? '';
      if (reason.length < 3) {
        return NextResponse.json({ error: 'cancellation_reason_required' }, { status: 400 });
      }
    }
    if (parsed.data.status === 'in_progress') {
      if (!parsed.data.start_code) throw new Error('start_code_required');
      const { data: booking } = await admin
        .from('bookings')
        .select('provider_id, status')
        .eq('id', params.id)
        .single();
      if (!booking) throw new Error('booking_not_found');
      if (booking.provider_id !== user.id) throw new Error('forbidden');
      if (booking.status !== 'arrived') throw new Error('invalid_status_transition');

      // 4-digit start codes have 10k possibilities: bound guesses per
      // provider+job even when Upstash is unconfigured (memory fallback).
      const { success } = await otpPhoneRateLimit().limit(`job-start:${user.id}:${params.id}`);
      if (!success) return NextResponse.json({ error: 'too_many_attempts' }, { status: 429 });
      const { data: verification, error: verificationError } = await admin.rpc(
        'verify_booking_start_code',
        {
          p_booking_id: params.id,
          p_provider_id: user.id,
          p_code: parsed.data.start_code,
        },
      );
      if (verificationError) throw new Error('start_code_verification_failed');
      if (verification !== 'verified') throw new Error(String(verification ?? 'invalid_start_code'));
    }

    const occurredAt = clampOccurredAt(parsed.data.occurred_at);
    const data = await updateJobStatus(admin, {
      bookingId: params.id,
      providerId: user.id,
      status: parsed.data.status,
      cancellationReason: parsed.data.cancellation_reason,
      occurredAt,
    });
    if (data?.customer_id) {
      await admin.from('notifications').insert({
        profile_id: data.customer_id,
        type: 'booking.status_changed',
        payload: { booking_id: params.id, status: parsed.data.status },
      });
    }
    if (eventId) {
      // Best effort: the CAS in updateJobStatus already prevents a double apply,
      // so a lost claim only costs one extra "duplicate" round trip later.
      await admin
        .from('provider_job_events')
        .insert({
          client_event_id: eventId,
          booking_id: params.id,
          provider_id: user.id,
          status: parsed.data.status,
          occurred_at: occurredAt,
        })
        .then(() => undefined, () => undefined);
    }
    return NextResponse.json(data);
  } catch (error: unknown) {
    const message = errorMessage(error);
    const status = message === 'forbidden' ? 403 : message === 'booking_not_found' ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
