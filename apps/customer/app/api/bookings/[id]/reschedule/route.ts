import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { extractErrorMessage, isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { rescheduleBooking } from '@urban-assist/domain';
import { z } from 'zod';
import { getRouteUser } from '@urban-assist/db/route-auth';

const Schema = z.object({ scheduled_at: z.string().datetime() });

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_time' }, { status: 400 });
  }

  try {
    await rescheduleBooking(createServiceRole(), {
      bookingId: params.id,
      userId: user.id,
      scheduledAt: parsed.data.scheduled_at,
    });
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const raw = extractErrorMessage(e).trim();
    const status = raw === 'forbidden' ? 403 : raw === 'booking_not_found' ? 404 : 400;
    const message = safeRouteError(e, 'failed_to_reschedule');
    if (message === 'failed_to_reschedule') console.error('[customer/bookings/reschedule] failed:', e);
    return NextResponse.json({ error: message }, { status });
  }
}
