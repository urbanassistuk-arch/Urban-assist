import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer } from '@urban-assist/db/server';
import { createServiceRole } from '@urban-assist/db/server';
import { createBooking } from '@urban-assist/domain';
import { bookingCreateRateLimit } from '@urban-assist/integrations/redis';

const Schema = z.object({
  provider_service_id: z.string().uuid().optional(),
  service_sku_id: z.string().uuid().optional(),
  address_id: z.string().uuid(),
  scheduled_at: z.string().datetime(),
  payment_method: z.enum(['card', 'cash']),
  promo_code: z.string().optional().nullable(),
  apply_wallet: z.boolean().optional(),
  notes: z.string().max(500).optional().nullable(),
  preferred_provider_id: z.string().uuid().optional().nullable(),
  addon_sku_ids: z.array(z.string().uuid()).max(10).optional(),
});

export async function POST(req: NextRequest) {
  const user = await (await getSupabaseServer()).auth.getUser();
  if (!user.data.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const rl = bookingCreateRateLimit();
  if (rl) {
    const { success } = await rl.limit(user.data.user.id);
    if (!success) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });
  }

  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const body = parsed.data;
  if (!body.provider_service_id && !body.service_sku_id) {
    return NextResponse.json({ error: 'service_required' }, { status: 400 });
  }

  try {
    const result = await createBooking(await getSupabaseServer(), createServiceRole(), {
      customerId: user.data.user.id,
      providerServiceId: body.provider_service_id,
      serviceSkuId: body.service_sku_id,
      addressId: body.address_id,
      scheduledAt: body.scheduled_at,
      paymentMethod: body.payment_method,
      promoCode: body.promo_code,
      applyWallet: body.apply_wallet,
      notes: body.notes,
      preferredProviderId: body.preferred_provider_id,
      addonSkuIds: body.addon_sku_ids,
    });
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'failed' }, { status: 400 });
  }
}
