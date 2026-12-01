import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { extractErrorMessage, isUuid, readOptionalJson, safeRouteError } from '@urban-assist/utils';
import { cancelBooking } from '@urban-assist/domain';
import { getRouteUser } from '@urban-assist/db/route-auth';

const Schema = z.object({ reason: z.string().trim().max(200).optional().nullable() });

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  const json = await readOptionalJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_reason' }, { status: 400 });
  const reason = parsed.data.reason?.trim() || null;

  try {
    await cancelBooking(createServiceRole(), {
      bookingId: params.id,
      userId: user.id,
      reason,
    });
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const raw = extractErrorMessage(e).trim();
    const status = raw === 'forbidden' ? 403 : raw === 'booking_not_found' ? 404 : 400;
    const message = safeRouteError(e, 'failed_to_cancel');
    if (message === 'failed_to_cancel') console.error('[customer/bookings/cancel] failed:', e);
    return NextResponse.json({ error: message }, { status });
  }
}
