import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { applyProviderJobEvent } from '@urban-assist/domain';
import { clampOccurredAt } from '@urban-assist/domain/job-status';
import { isUuid, safeRouteError } from '@urban-assist/utils';
import { appendBookingStatus } from '@urban-assist/integrations/firebase';
import { getRouteUser } from '@urban-assist/db/route-auth';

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

function errorMessage(error: unknown): string {
  const msg = safeRouteError(error, 'completion_failed');
  if (msg === 'completion_failed') console.error('[provider/jobs/complete] failed:', error);
  return msg;
}

function errorStatus(message: string): number {
  if (message === 'forbidden') return 403;
  if (message === 'booking_not_found') return 404;
  if (message === 'client_event_scope_mismatch') return 409;
  if (message === 'too_many_attempts') return 429;
  return 400;
}

/** A deterministic path lets a replayed upload land on the same object. */
function storagePathFor(bookingId: string, eventId: string | null, type: string): string {
  const extension = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  return `${bookingId}/${eventId ?? crypto.randomUUID()}.${extension}`;
}

/** Supabase Storage answers 409 Duplicate when the deterministic path exists. */
function isAlreadyUploaded(error: { statusCode?: string | number; status?: number; message?: string }) {
  return (
    String(error.statusCode ?? '') === '409' ||
    error.status === 409 ||
    /already exists|duplicate/i.test(error.message ?? '')
  );
}

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  let uploadedPath: string | null = null;
  let createdUpload = false;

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
    const eventId = fieldParsed.data.client_event_id ?? null;
    const occurredAt = clampOccurredAt(fieldParsed.data.occurred_at);

    if (
      photo instanceof File &&
      (photo.size > MAX_PHOTO_BYTES || !ALLOWED_PHOTO_TYPES.has(photo.type))
    ) {
      throw new Error('invalid_completion_photo');
    }

    const admin = createServiceRole();

    // Cheap pre-flight so an unauthorized or plainly stale request never writes
    // to storage. The RPC below stays the authority on the transition: a
    // replayed completion has an already-completed booking, and only the RPC
    // can tell that apart from a provider completing a job twice.
    const { data: booking } = await admin
      .from('bookings')
      .select('id, customer_id, provider_id, status')
      .eq('id', params.id)
      .single();
    if (!booking) throw new Error('booking_not_found');
    if (booking.provider_id !== user.id) throw new Error('forbidden');
    if (booking.status !== 'in_progress' && !(eventId && booking.status === 'completed')) {
      throw new Error('invalid_status_transition');
    }

    let storagePath: string | null = null;
    if (photo instanceof File && photo.size > 0) {
      storagePath = storagePathFor(booking.id, eventId, photo.type);
      const { error: uploadError } = await admin.storage
        .from('completion-photos')
        .upload(storagePath, photo, { contentType: photo.type, upsert: false });
      if (uploadError) {
        if (!isAlreadyUploaded(uploadError)) throw uploadError;
        // Same event replayed: the original upload is already referenced.
      } else {
        uploadedPath = storagePath;
        createdUpload = true;
      }
    }

    const { booking: completed, duplicate } = await applyProviderJobEvent(admin, {
      bookingId: params.id,
      providerId: user.id,
      status: 'completed',
      occurredAt,
      clientEventId: eventId,
      completionReport: JSON.stringify({ notes, storage_path: storagePath }),
    });

    if (duplicate) {
      // Nothing was written. A photo this attempt created belongs to an event
      // that never landed (or never will), so remove it rather than orphan it.
      if (createdUpload && uploadedPath) {
        await admin.storage.from('completion-photos').remove([uploadedPath]);
      }
      return NextResponse.json({ ...completed, duplicate: true });
    }

    // Post-commit fan-out. The completion is already durable; a mirror or
    // notification failure must not turn it into an error the outbox retries.
    try {
      await appendBookingStatus({
        booking_id: completed.id,
        customer_id: completed.customer_id,
        provider_id: completed.provider_id,
        status: 'completed',
        actor_id: user.id,
        actor_role: 'provider',
        source: 'provider',
      });
    } catch (err) {
      console.error(
        '[jobs/complete] appendBookingStatus failed',
        params.id,
        err instanceof Error ? err.message : err,
      );
    }

    const { error: notifyError } = await admin.from('notifications').insert({
      profile_id: completed.customer_id,
      type: 'booking.completed',
      payload: { booking_id: completed.id },
    });
    if (notifyError) {
      console.error('[jobs/complete] notification insert failed', params.id, notifyError.message);
    }

    return NextResponse.json(completed);
  } catch (error: unknown) {
    // The booking did not move: drop the object this attempt uploaded. A file
    // that already existed (409) is left alone — it belongs to the applied event.
    if (createdUpload && uploadedPath) {
      try {
        const admin = createServiceRole();
        await admin.storage.from('completion-photos').remove([uploadedPath]);
      } catch {
        /* the original error is the one the caller needs */
      }
    }
    const message = errorMessage(error);
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
