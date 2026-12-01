import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { computeNetServicePrice } from '@urban-assist/domain';
import { SelectionsSchema, toSkuSelections } from '../../../lib/booking-selections';
import { getRouteRole } from '@urban-assist/db/route-auth';
import { readJson, safeRouteError } from '@urban-assist/utils';

export const dynamic = 'force-dynamic';

const Schema = z.object({
  provider_service_id: z.string().uuid().optional(),
  service_sku_id: z.string().uuid().optional(),
  address_id: z.string().uuid(),
  scheduled_at: z.string().datetime(),
  addon_sku_ids: z.array(z.string().uuid()).max(10).optional(),
  selections: SelectionsSchema,
});

/**
 * Display quote. Same math as createBooking (shared computeNetServicePrice), so
 * the "Pay £X" button always matches the Stripe intent amount. Promo/VAT stay
 * client-side via quote() on top of net_pence — identical to the server path.
 */
export async function POST(req: Request) {
  const { user, denied } = await getRouteRole(await getSupabaseServer(), 'customer');
  if (!user) return denied;

  const { success } = await writeRateLimit('quote').limit(user.id);
  if (!success) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  if (!parsed.data.provider_service_id && !parsed.data.service_sku_id) {
    return NextResponse.json({ error: 'service_required' }, { status: 400 });
  }

  try {
    const { basePence, netPence } = await computeNetServicePrice(createServiceRole(), {
      providerServiceId: parsed.data.provider_service_id,
      serviceSkuId: parsed.data.service_sku_id,
      addressId: parsed.data.address_id,
      scheduledAt: parsed.data.scheduled_at,
      ownerId: user.id,
      addonSkuIds: parsed.data.addon_sku_ids,
      selections: toSkuSelections(parsed.data.selections),
    });
    return NextResponse.json({ base_pence: basePence, net_pence: netPence });
  } catch (e: unknown) {
    console.error('[quote] failed:', e);
    return NextResponse.json({ error: safeRouteError(e, 'quote_failed') }, { status: 400 });
  }
}
