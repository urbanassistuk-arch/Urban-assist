import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { isUuid } from '@urban-assist/utils';
import { cancelBooking } from '@urban-assist/domain';

const Schema = z.object({ reason: z.string().trim().max(200).optional().nullable() });

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  const { data: { user } } = await (await getSupabaseServer()).auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const parsed = Schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'invalid_reason' }, { status: 400 });
  const reason = parsed.data.reason?.trim() || null;

  try {
    await cancelBooking(createServiceRole(), {
      bookingId: params.id,
      userId: user.id,
      reason,
    });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    const status = e.message === 'forbidden' ? 403 : e.message === 'booking_not_found' ? 404 : 400;
    return NextResponse.json({ error: e.message ?? 'failed_to_cancel' }, { status });
  }
}
