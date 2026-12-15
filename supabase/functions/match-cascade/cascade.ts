// Core matching + sweeper logic for match-cascade (isolated from Deno HTTP entrypoint for testing).
import { captureEdgeException, captureEdgeMessage } from '../_shared/sentry.ts';

export const ORPHAN_GRACE_MS = 30_000;
export const LOCATION_MAX_AGE_MS = 2 * 60 * 60 * 1000;
export const LIVENESS_WINDOW_MS = 3 * 60 * 60 * 1000;
const SWEEP_BATCH_LIMIT = 50;
const SWEEP_SCAN_LIMIT = 500;
const SWEEP_OFFERS_CHUNK = 100;

export interface CascadeDeps {
  db: any;
  redis: {
    get<T = unknown>(key: string): Promise<T | null>;
    set(key: string, value: unknown, opts?: { nx?: boolean; ex?: number }): Promise<unknown>;
    setex(key: string, ttl: number, value: unknown): Promise<unknown>;
    del(key: string): Promise<unknown>;
  };
  offerTtlSeconds: number;
  now?: () => number;
}

function isLive(lastSeenAt: string | null | undefined, nowMs: number): boolean {
  if (!lastSeenAt) return true;
  const at = Date.parse(lastSeenAt);
  return !Number.isFinite(at) || nowMs - at <= LIVENESS_WINDOW_MS;
}

async function onlineSet(deps: CascadeDeps, ids: string[]): Promise<Set<string>> {
  const online: string[] = [];
  const misses: string[] = [];
  for (const id of ids) {
    const ok = await deps.redis.get(`provider:online:${id}`);
    if (ok === '1') online.push(id);
    else misses.push(id);
  }
  if (!misses.length) return new Set(online);

  const { data: profiles, error } = await deps.db
    .from('profiles')
    .select('id, is_online')
    .in('id', misses);
  if (error) throw error;
  for (const p of profiles ?? []) {
    if (p.is_online) {
      online.push(p.id);
      await deps.redis.setex(`provider:online:${p.id}`, 60, '1');
    }
  }
  return new Set(online);
}

async function locationMap(
  deps: CascadeDeps,
  ids: string[],
  nowMs: number,
): Promise<Map<string, { lat: number; lng: number }>> {
  const map = new Map<string, { lat: number; lng: number }>();
  const misses: string[] = [];
  for (const id of ids) {
    const raw = await deps.redis.get<{ lat: number; lng: number }>(`provider:loc:${id}`);
    if (raw) map.set(id, raw);
    else misses.push(id);
  }
  if (misses.length) {
    const { data: locs, error } = await deps.db
      .from('provider_location')
      .select('provider_id, lat, lng, updated_at, recorded_at')
      .in('provider_id', misses);
    if (error) throw error;
    for (const l of locs ?? []) {
      const at = Date.parse(l.recorded_at ?? l.updated_at ?? '');
      if (!Number.isFinite(at) || nowMs - at > LOCATION_MAX_AGE_MS) continue;
      map.set(l.provider_id, { lat: l.lat, lng: l.lng });
      await deps.redis.setex(`provider:loc:${l.provider_id}`, 300, { lat: l.lat, lng: l.lng });
    }
  }
  return map;
}

async function unavailableSet(
  deps: CascadeDeps,
  ids: string[],
  scheduledAt: string | null,
): Promise<Set<string>> {
  if (!scheduledAt || !ids.length) return new Set();
  const when = new Date(scheduledAt);
  const dateStr = when.toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
  const timeStr = when.toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hourCycle: 'h23' });
  const weekday = new Date(`${dateStr}T00:00:00Z`).getUTCDay();

  const [offsRes, slotsRes] = await Promise.all([
    deps.db
      .from('time_off')
      .select('provider_id')
      .in('provider_id', ids)
      .lte('start_date', dateStr)
      .gte('end_date', dateStr),
    deps.db
      .from('availability_slots')
      .select('provider_id, weekday, start_time, end_time')
      .in('provider_id', ids),
  ]);
  if (offsRes.error) throw offsRes.error;
  if (slotsRes.error) throw slotsRes.error;
  const offs = offsRes.data;
  const slots = slotsRes.data;
  const out = new Set<string>((offs ?? []).map((o: any) => String(o.provider_id)));
  const hasSlots = new Set<string>((slots ?? []).map((s: any) => String(s.provider_id)));
  const fits = new Set<string>(
    (slots ?? [])
      .filter((s: any) => s.weekday === weekday && s.start_time <= timeStr && s.end_time >= timeStr)
      .map((s: any) => String(s.provider_id)),
  );
  for (const id of hasSlots) if (!fits.has(id)) out.add(id);
  return out;
}

function hav(a: number, b: number, c: number, d: number) {
  const R = 6371;
  const dLat = ((c - a) * Math.PI) / 180;
  const dLng = ((d - b) * Math.PI) / 180;
  const lat1 = (a * Math.PI) / 180;
  const lat2 = (c * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Aikido 9.7: unpaid card bookings never reach providers. Mirrors isBookingDispatchable in @urban-assist/domain. */
async function isDispatchable(deps: CascadeDeps, bookingId: string): Promise<boolean> {
  const { data: booking, error } = await deps.db.from('bookings').select('payment_method').eq('id', bookingId).maybeSingle();
  if (error) throw error;
  if (!booking || (booking as any).payment_method !== 'card') return true;
  const { count, error: payErr } = await deps.db
    .from('payments')
    .select('id', { count: 'exact', head: true })
    .eq('booking_id', bookingId)
    .eq('status', 'succeeded');
  if (payErr) throw payErr;
  return (count ?? 0) > 0;
}

export async function sendNext(
  deps: CascadeDeps,
  bookingId: string,
): Promise<'offered' | 'unmatched' | 'skipped'> {
  const lockKey = `lock:booking:${bookingId}`;
  const locked = (await deps.redis.set(lockKey, '1', { nx: true, ex: 5 })) === 'OK';
  if (!locked) return 'skipped';

  const nowMs = (deps.now ?? Date.now)();
  try {
    const { data: booking, error: bookingErr } = await deps.db
      .from('bookings')
      .select('id, category_id, address_id, scheduled_at, addresses!inner(lat,lng)')
      .eq('id', bookingId)
      .eq('status', 'pending_match')
      .maybeSingle();
    if (bookingErr) throw bookingErr;
    if (!booking) return 'skipped';
    if (!(await isDispatchable(deps, bookingId))) return 'skipped';

    // Guard against concurrent kickoff/sweeper/createBooking creating a duplicate pending offer.
    const { count: livePendingCount, error: pendingErr } = await deps.db
      .from('booking_offers')
      .select('id', { count: 'exact', head: true })
      .eq('booking_id', bookingId)
      .eq('status', 'pending');
    if (pendingErr) throw pendingErr;
    if ((livePendingCount ?? 0) > 0) return 'skipped';

    const lat = (booking as any).addresses?.lat;
    const lng = (booking as any).addresses?.lng;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      console.error('match-cascade: booking_address_not_geocoded', bookingId);
      await captureEdgeMessage('match-cascade', 'booking_address_not_geocoded', {
        level: 'warning',
        extra: { booking_id: bookingId },
      });
      const { error: unmatchErr } = await deps.db
        .from('bookings')
        .update({ status: 'unmatched' })
        .eq('id', bookingId)
        .eq('status', 'pending_match');
      if (unmatchErr) throw unmatchErr;
      await deps.redis.del(`offer:active:${bookingId}`);
      return 'unmatched';
    }

    const { data: services, error: svcErr } = await deps.db
      .from('provider_services')
      .select(
        'provider_id, profiles!inner(id,rating_avg,acceptance_rate,kyc_status,is_blocked,registration_completed,last_seen_at)',
      )
      .eq('category_id', (booking as any).category_id)
      .eq('is_active', true);
    if (svcErr) throw svcErr;
    if (!services?.length) {
      const { error: unmatchErr } = await deps.db
        .from('bookings')
        .update({ status: 'unmatched' })
        .eq('id', bookingId)
        .eq('status', 'pending_match');
      if (unmatchErr) throw unmatchErr;
      await deps.redis.del(`offer:active:${bookingId}`);
      return 'unmatched';
    }

    const ids = services.map((s: any) => s.provider_id);
    const [online, locMap, unavailable] = await Promise.all([
      onlineSet(deps, ids),
      locationMap(deps, ids, nowMs),
      unavailableSet(deps, ids, (booking as any).scheduled_at),
    ]);

    const { data: gatingItems, error: gatingErr } = await deps.db
      .from('training_items')
      .select('id, pass_score')
      .eq('category_id', (booking as any).category_id)
      .eq('is_active', true)
      .eq('gates_category', true);
    if (gatingErr) throw gatingErr;

    const eligibleProviders = new Set<string>();
    if (gatingItems && gatingItems.length > 0) {
      const itemIds = gatingItems.map((item: any) => item.id);
      const { data: completions, error: compErr } = await deps.db
        .from('provider_training_completions')
        .select('provider_id, item_id, score')
        .in('provider_id', ids)
        .in('item_id', itemIds);
      if (compErr) throw compErr;

      for (const pid of ids) {
        const pComps = (completions ?? []).filter((c: any) => c.provider_id === pid);
        const passedAll = gatingItems.every((item: any) => {
          const comp = pComps.find((c: any) => c.item_id === item.id);
          if (!comp) return false;
          return item.pass_score == null || (comp.score != null && comp.score >= item.pass_score);
        });
        if (passedAll) eligibleProviders.add(pid);
      }
    }

    const { data: prev, error: prevErr } = await deps.db
      .from('booking_offers')
      .select('provider_id')
      .eq('booking_id', bookingId);
    if (prevErr) throw prevErr;
    const seen = new Set((prev ?? []).map((o: any) => o.provider_id));

    const cands = (services as any[])
      .filter((s: any) => {
        const pid = s.profiles?.id ?? s.provider_id;
        const isTrainingOk = !gatingItems?.length || eligibleProviders.has(s.provider_id);
        return (
          online.has(pid) &&
          isLive(s.profiles?.last_seen_at, nowMs) &&
          !unavailable.has(s.provider_id) &&
          s.profiles?.kyc_status === 'approved' &&
          !s.profiles?.is_blocked &&
          s.profiles?.registration_completed !== false &&
          !seen.has(s.provider_id) &&
          isTrainingOk
        );
      })
      .map((s: any) => {
        const loc = locMap.get(s.provider_id);
        const distance_km = loc ? hav(lat, lng, loc.lat, loc.lng) : 10;
        const distScore = Math.max(0, 1 - distance_km / 15);
        const rating = Number(s.profiles.rating_avg ?? 0) / 5;
        const accept = Number(s.profiles.acceptance_rate ?? 1);
        return { id: s.provider_id, score: distScore * 0.5 + rating * 0.3 + accept * 0.2 };
      })
      .sort((a: any, b: any) => b.score - a.score)
      .slice(0, 20);

    if (!cands.length) {
      const { error: unmatchErr } = await deps.db
        .from('bookings')
        .update({ status: 'unmatched' })
        .eq('id', bookingId)
        .eq('status', 'pending_match');
      if (unmatchErr) throw unmatchErr;
      await deps.redis.del(`offer:active:${bookingId}`);
      return 'unmatched';
    }

    const { count, error: countErr } = await deps.db
      .from('booking_offers')
      .select('id', { count: 'exact', head: true })
      .eq('booking_id', bookingId);
    if (countErr) throw countErr;

    const respondsBy = new Date(nowMs + deps.offerTtlSeconds * 1000).toISOString();
    const { data: offer, error } = await deps.db
      .from('booking_offers')
      .insert({
        booking_id: bookingId,
        provider_id: cands[0].id,
        rank: (count ?? 0) + 1,
        responds_by: respondsBy,
        status: 'pending',
      })
      .select()
      .single();
    if (error) throw error;

    await deps.redis.setex(`offer:active:${bookingId}`, deps.offerTtlSeconds, {
      offer_id: offer.id,
      provider_id: cands[0].id,
      rank: (count ?? 0) + 1,
    });

    const { error: notifErr } = await deps.db.from('notifications').insert({
      profile_id: cands[0].id,
      type: 'offer.new',
      payload: { booking_id: bookingId, offer_id: offer.id, responds_by: respondsBy },
    });
    if (notifErr) {
      await captureEdgeException('match-cascade', notifErr, {
        extra: { stage: 'offer_notification_insert', booking_id: bookingId, offer_id: offer.id },
      });
    }
    return 'offered';
  } finally {
    await deps.redis.del(lockKey);
  }
}

export async function runCascadeTick(
  deps: CascadeDeps,
): Promise<{ expired: number; swept: number; unmatched: number; errors: number }> {
  const nowMs = (deps.now ?? Date.now)();
  const nowIso = new Date(nowMs).toISOString();

  const { data: stale, error: staleErr } = await deps.db
    .from('booking_offers')
    .select('id, booking_id')
    .eq('status', 'pending')
    .lt('responds_by', nowIso);
  if (staleErr) {
    await captureEdgeException('match-cascade', staleErr, { extra: { stage: 'stale_offer_query' } });
    throw staleErr;
  }

  let expired = 0;
  let swept = 0;
  let unmatched = 0;
  let errors = 0;

  for (const offer of stale ?? []) {
    const { data: claimed, error: claimErr } = await deps.db
      .from('booking_offers')
      .update({ status: 'expired', responded_at: nowIso })
      .eq('id', offer.id)
      .eq('status', 'pending')
      .lt('responds_by', nowIso)
      .select('id')
      .maybeSingle();
    if (claimErr) {
      errors += 1;
      await captureEdgeException('match-cascade', claimErr, {
        extra: { stage: 'expire_claim', offer_id: offer.id, booking_id: offer.booking_id },
      });
      continue;
    }
    if (!claimed) continue;

    expired += 1;
    try {
      const outcome = await sendNext(deps, offer.booking_id);
      if (outcome === 'unmatched') unmatched += 1;
    } catch (err) {
      errors += 1;
      await captureEdgeException('match-cascade', err, {
        extra: { stage: 'expire_cascade', offer_id: offer.id, booking_id: offer.booking_id },
      });
    }
  }

  // Sweeper: recover pending_match bookings that lost their offer (failed kickoff,
  // post-decline sendNext failure, etc.) after a brief grace window so in-flight
  // booking payment setup is never raced. Scans up to SWEEP_SCAN_LIMIT active
  // pending_match rows so 50+ healthy bookings with live offers cannot starve orphans.
  const orphanCutoff = new Date(nowMs - ORPHAN_GRACE_MS).toISOString();
  const { data: pendingBookings, error: pendingErr } = await deps.db
    .from('bookings')
    .select('id')
    .eq('status', 'pending_match')
    .lt('created_at', orphanCutoff)
    .order('created_at', { ascending: true })
    .limit(SWEEP_SCAN_LIMIT);

  if (pendingErr) {
    errors += 1;
    await captureEdgeException('match-cascade', pendingErr, { extra: { stage: 'sweeper_bookings_query' } });
    return { expired, swept, unmatched, errors };
  }

  if (pendingBookings?.length) {
    const candidateIds = (pendingBookings as Array<{ id: string }>).map((b) => b.id);
    const withPendingOffer = new Set<string>();
    for (let i = 0; i < candidateIds.length; i += SWEEP_OFFERS_CHUNK) {
      const chunk = candidateIds.slice(i, i + SWEEP_OFFERS_CHUNK);
      const { data: activeOffers, error: offersErr } = await deps.db
        .from('booking_offers')
        .select('booking_id')
        .in('booking_id', chunk)
        .eq('status', 'pending');

      if (offersErr) {
        errors += 1;
        await captureEdgeException('match-cascade', offersErr, { extra: { stage: 'sweeper_offers_query' } });
        return { expired, swept, unmatched, errors };
      }
      for (const o of (activeOffers ?? []) as Array<{ booking_id: string }>) {
        withPendingOffer.add(o.booking_id);
      }
    }

    for (const bookingId of candidateIds) {
      if (swept >= SWEEP_BATCH_LIMIT) break;
      if (withPendingOffer.has(bookingId)) continue;
      try {
        const outcome = await sendNext(deps, bookingId);
        if (outcome === 'offered' || outcome === 'unmatched') swept += 1;
        if (outcome === 'unmatched') unmatched += 1;
      } catch (err) {
        errors += 1;
        await captureEdgeException('match-cascade', err, {
          extra: { stage: 'sweeper_send_next', booking_id: bookingId },
        });
      }
    }
  }

  return { expired, swept, unmatched, errors };
}
