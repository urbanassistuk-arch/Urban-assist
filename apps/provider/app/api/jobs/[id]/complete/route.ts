import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { clampOccurredAt } from '@urban-assist/domain/job-status';
import { isUuid } from '@urban-assist/utils';
import { appendBookingStatus } from '@urban-assist/integrations/firebase';

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

// The string fields actually read from the multipart form. client_event_id and
// occurred_at stay lenient (.catch(null)): a malformed idempotency key must
// not turn a valid completion into a 400 — it degrades to no dedupe, and
// occurred_at is clamped by clampOccurredAt anyway.
const FormSchema = z.object({
  notes: z.string().trim().min(1).max(2000),
  client_event_id: z.string().uuid().nullish().catch(null),
  occurred_at: z.string().max(64).nullish().catch(null),
});

/** What the duplicate path returns — the columns the job screen merges into state. */
const BOOKING_COLUMNS =
  'id, status, customer_id, provider_id, arrived_at, started_at, completed_at, cancelled_at, cancellation_reason, completion_report';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'completion_failed';
}

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  const {
    data: { user },
  } = await (await getSupabaseServer()).auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  try {
    const form = await req.formData();
    const fieldParsed = FormSchema.safeParse({
      notes: form.get('notes'),
      client_event_id: form.get('client_event_id'),
      occurred_at: form.get('occurred_at'),
    });
    if (!fieldParsed.success) throw new Error('invalid_completion_notes');
    const notes = fieldParsed.data.notes;
    const photo = form.get('photo');
    // Offline outbox (PR6): optional idempotency key + client event time.
    const eventId = fieldParsed.data.client_event_id;
    const occurredAt = clampOccurredAt(fieldParsed.data.occurred_at);

    if (
      photo instanceof File &&
      (photo.size > MAX_PHOTO_BYTES || !ALLOWED_PHOTO_TYPES.has(photo.type))
    ) {
      throw new Error('invalid_completion_photo');
    }

    const admin = createServiceRole();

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

    const { data: booking } = await admin
      .from('bookings')
      .select('id, customer_id, provider_id, status')
      .eq('id', params.id)
      .single();
    if (!booking) throw new Error('booking_not_found');
    if (booking.provider_id !== user.id) throw new Error('forbidden');
    if (booking.status !== 'in_progress') throw new Error('invalid_status_transition');

    let storagePath: string | null = null;
    if (photo instanceof File && photo.size > 0) {
      const extension =
        photo.type === 'image/png' ? 'png' : photo.type === 'image/webp' ? 'webp' : 'jpg';
      storagePath = `${booking.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await admin.storage
        .from('completion-photos')
        .upload(storagePath, photo, { contentType: photo.type, upsert: false });
      if (uploadError) throw uploadError;
    }

    const completionReport = JSON.stringify({ notes, storage_path: storagePath });
    const { data: completed, error: completionError } = await admin
      .from('bookings')
      .update({
        status: 'completed',
        completed_at: occurredAt,
        completion_report: completionReport,
      })
      .eq('id', booking.id)
      .eq('provider_id', user.id)
      .eq('status', 'in_progress')
      .select()
      .single();
    if (completionError || !completed) {
      if (storagePath) await admin.storage.from('completion-photos').remove([storagePath]);
      throw new Error('completion_conflict');
    }

    await appendBookingStatus({
      booking_id: completed.id,
      customer_id: completed.customer_id,
      provider_id: completed.provider_id,
      status: 'completed',
      actor_id: user.id,
      actor_role: 'provider',
      source: 'provider',
    });

    await admin.from('notifications').insert({
      profile_id: booking.customer_id,
      type: 'booking.completed',
      payload: { booking_id: booking.id },
    });

    if (eventId) {
      await admin
        .from('provider_job_events')
        .insert({
          client_event_id: eventId,
          booking_id: booking.id,
          provider_id: user.id,
          status: 'completed',
          occurred_at: occurredAt,
        })
        .then(() => undefined, () => undefined);
    }

    return NextResponse.json(completed);
  } catch (error: unknown) {
    const message = errorMessage(error);
    const status = message === 'forbidden' ? 403 : message === 'booking_not_found' ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
