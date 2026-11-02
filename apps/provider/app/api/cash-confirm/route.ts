// Both sides confirm cash collection. Booking is marked paid once
// either party flips it (provider in practice; customer can corroborate).
// ponytail: twin of apps/customer/app/api/cash-confirm/route.ts, plus occurred_at.
// confirmCashPayment() checks booking participation server-side, so the same
// handler is correct for either role.

import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { confirmCashPayment } from '@urban-assist/domain';
import { clampOccurredAt } from '@urban-assist/domain/job-status';

// occurred_at: the provider offline outbox replays a cash confirmation later;
// record when it was tapped (clamped like job events), not when it arrived.
// The provider app is a deliberate divergence from the customer twin here.
const Schema = z.object({
  booking_id: z.string().uuid(),
  occurred_at: z.string().datetime({ offset: true }).optional(),
  client_event_id: z.string().uuid().optional(),
});

export async function POST(req: NextRequest) {
  const { data: { user } } = await (await getSupabaseServer()).auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  try {
    await confirmCashPayment(await getSupabaseServer(), createServiceRole(), {
      bookingId: parsed.data.booking_id,
      userId: user.id,
      occurredAt: clampOccurredAt(parsed.data.occurred_at),
    });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'failed' }, { status: 400 });
  }
}
