import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { isUuid } from '@urban-assist/utils';
import { photoUploadRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { getRouteUser } from '@urban-assist/db/route-auth';

/**
 * Proof-of-work photo, decoupled from completion (P4 of the provider offline
 * plan). The completion report (tiny JSON) is sent first so a job never waits
 * on a photo over a weak link; the photo follows here, possibly much later
 * from the offline outbox.
 *
 * Idempotent on client_event_id: the object path is deterministic, so a replay
 * of an upload whose answer was lost lands on the same object (409 = already
 * stored) and the report is (re)pointed at it.
 */
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EventId = z.string().uuid();

function extensionFor(type: string): string {
  return type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
}

function isAlreadyUploaded(error: { statusCode?: string | number; status?: number; message?: string }) {
  return (
    String(error.statusCode ?? '') === '409' ||
    error.status === 409 ||
    /already exists|duplicate/i.test(error.message ?? '')
  );
}

function parseReport(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'string' || !raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    // Legacy plain-text report: keep it as the notes.
    return { notes: raw };
  }
}

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  const rlRes = await photoUploadRateLimit().limit(user.id);
  if (!rlRes.success) return rateLimited(rlRes, 'too_many_requests', 3600);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'invalid_completion_photo' }, { status: 400 });
  }
  const photo = form.get('photo');
  const eventId = EventId.safeParse(form.get('client_event_id'));
  if (!eventId.success) return NextResponse.json({ error: 'client_event_id_required' }, { status: 400 });
  if (
    !(photo instanceof File) ||
    photo.size === 0 ||
    photo.size > MAX_PHOTO_BYTES ||
    !ALLOWED_PHOTO_TYPES.has(photo.type)
  ) {
    return NextResponse.json({ error: 'invalid_completion_photo' }, { status: 400 });
  }

  const admin = createServiceRole();
  const { data: booking } = await admin
    .from('bookings')
    .select('id, provider_id, status, completion_report')
    .eq('id', params.id)
    .maybeSingle();
  if (!booking) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  if (booking.provider_id !== user.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  // Photos attach to a completed job; the outbox sends the completion first.
  if (booking.status !== 'completed') {
    return NextResponse.json({ error: 'invalid_status_transition' }, { status: 400 });
  }

  const storagePath = `${booking.id}/${eventId.data}.${extensionFor(photo.type)}`;
  const report = parseReport(booking.completion_report);
  if (report.storage_path === storagePath) {
    return NextResponse.json({ ok: true, storage_path: storagePath, duplicate: true });
  }

  let created = false;
  const { error: uploadError } = await admin.storage
    .from('completion-photos')
    .upload(storagePath, photo, { contentType: photo.type, upsert: false });
  if (uploadError) {
    if (!isAlreadyUploaded(uploadError)) {
      console.error('[jobs/photo] upload failed', params.id, uploadError.message);
      return NextResponse.json({ error: 'photo_upload_failed' }, { status: 502 });
    }
  } else {
    created = true;
  }

  const { error: updateError } = await admin
    .from('bookings')
    .update({ completion_report: JSON.stringify({ ...report, storage_path: storagePath }) })
    .eq('id', booking.id)
    .eq('provider_id', user.id)
    .eq('status', 'completed');
  if (updateError) {
    // Keep storage consistent with the row: drop an object nothing references.
    if (created) await admin.storage.from('completion-photos').remove([storagePath]).catch(() => undefined);
    console.error('[jobs/photo] report update failed', params.id, updateError.message);
    return NextResponse.json({ error: 'photo_attach_failed' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, storage_path: storagePath, duplicate: !created });
}
