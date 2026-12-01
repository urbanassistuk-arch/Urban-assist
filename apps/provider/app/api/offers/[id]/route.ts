import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer } from '@urban-assist/db/server';
import { createServiceRole } from '@urban-assist/db/server';
import { respondToOffer, track } from '@urban-assist/domain';
import { isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { offerRespondRateLimit } from '@urban-assist/integrations/redis';
import { getRouteUser } from '@urban-assist/db/route-auth';

const Schema = z.object({
  accept: z.boolean(),
  decline_reason: z.string().max(200).optional().nullable(),
});

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'offer_not_found' }, { status: 404 });
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  const rl = offerRespondRateLimit();
  const { success } = await rl.limit(user.id);
  if (!success) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const admin = createServiceRole();
  try {
    const result = await respondToOffer(admin, {
      offerId: params.id,
      providerId: user.id,
      accept: parsed.data.accept,
      declineReason: parsed.data.decline_reason ?? undefined,
    });
    track(admin, user.id, {
      type: parsed.data.accept ? 'offer.accepted' : 'offer.declined',
      payload: { booking_id: result.bookingId, provider_id: user.id },
    });
    return NextResponse.json(result);
  } catch (e: unknown) {
    const message = safeRouteError(e, 'failed', { allowProse: true });
    if (message === 'failed') console.error('[provider/offers] respond failed:', e);
    if (parsed.data.accept && /training|Complete /i.test(message)) {
      // Best-effort instrumentation for blocked accepts.
      const { data: offerRow } = await admin
        .from('booking_offers')
        .select('booking_id, bookings(category_id)')
        .eq('id', params.id)
        .maybeSingle();
      const booking = Array.isArray(offerRow?.bookings)
        ? offerRow?.bookings[0]
        : offerRow?.bookings;
      track(admin, user.id, {
        type: 'offer.blocked_training',
        payload: {
          booking_id: offerRow?.booking_id ?? params.id,
          provider_id: user.id,
          category_id: booking?.category_id ?? null,
          // Filter-time skips report 'candidate_filter'; reaching here means the
          // offer predated an eligibility change and was blocked at accept.
          stage: 'accept',
        },
      });
    }
    // The booking overlaps a job this provider already holds. 409 rather than 400 —
    // the request was well formed, the schedule just moved under it.
    if (message === 'provider_schedule_conflict') {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    // A concurrent attempt on the same offer holds the lock (typically the
    // provider's own retry over a slow link). Transient: tell the client to
    // retry — respondToOffer is idempotent, so the retry reports the outcome.
    if (message === 'offer_locked') {
      return NextResponse.json({ error: message }, { status: 503, headers: { 'retry-after': '1' } });
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
