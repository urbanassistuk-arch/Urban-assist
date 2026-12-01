import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@urban-assist/db/server';
import { createServiceRole } from '@urban-assist/db/server';
import { isUuid, safeRouteError } from '@urban-assist/utils';
import { retryMatching } from '@urban-assist/domain';
import { getRouteUser } from '@urban-assist/db/route-auth';

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  try {
    await retryMatching(await getSupabaseServer(), createServiceRole(), {
      bookingId: params.id,
      userId: user.id,
    });
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const message = safeRouteError(e, 'failed_to_retry');
    if (message === 'failed_to_retry') console.error('[customer/bookings/retry] failed:', e);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
