import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { expireOfferIfStale } from '@urban-assist/domain/matching';
import { isUuid, safeRouteError } from '@urban-assist/utils';
import { getRouteUser } from '@urban-assist/db/route-auth';

const IdSchema = z.string().uuid();

export async function POST(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'offer_not_found' }, { status: 404 });
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  const id = IdSchema.safeParse(params.id);
  if (!id.success) return NextResponse.json({ error: id.error.flatten() }, { status: 400 });

  const admin = createServiceRole();
  try {
    // The offer must belong to the caller. Without this any authenticated provider
    // could expire a stranger's stale offer and force the dispatch cascade to move
    // on. The sibling PATCH route gets this via respondToOffer's provider_id check
    // (matching-engine.ts); this route had no equivalent.
    const { data: offer } = await admin
      .from('booking_offers')
      .select('provider_id')
      .eq('id', id.data)
      .maybeSingle();
    if (!offer) return NextResponse.json({ error: 'offer_not_found' }, { status: 404 });
    if (offer.provider_id !== user.id) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }

    const result = await expireOfferIfStale(admin, id.data);
    return NextResponse.json(result);
  } catch (e: unknown) {
    const message = safeRouteError(e, 'failed_to_expire_offer');
    if (message === 'failed_to_expire_offer') console.error('[provider/offers/expire] failed:', e);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
