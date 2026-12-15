import type { SupabaseClient } from '@supabase/supabase-js';
import { OFFER_TTL_SECONDS } from '@urban-assist/utils/constants';
import { haversineKm } from '@urban-assist/utils';
import {
  setActiveOffer, clearActiveOffer,
  acquireLock, releaseLock,
  getCached, setCached,
  providerOnlineKey, providerLocKey, bookingLockKey,
  TTL,
} from '@urban-assist/integrations/redis';
import { appendBookingStatus } from '@urban-assist/integrations/firebase';
import { loadCategoryTrainingEligibility } from '../../training/eligibility-loader';
import { isCategoryTrainingEligible } from '../../training/quiz';
import { track } from '../../analytics/services/analytics-service';
import { emailBookingAssigned } from '../../notifications/email';

interface Candidate {
  provider_id: string;
  distance_km: number;
  rating: number;
  acceptance_rate: number;
}

/**
 * Ranking used to decide who is offered a job: 50% proximity, 30% rating,
 * 20% acceptance rate. Distance stops contributing beyond 15km.
 *
 * Exported for tests — this decides who gets work, so the weights are worth pinning.
 */
export function score(c: Candidate): number {
  const distScore = Math.max(0, 1 - c.distance_km / 15);
  const ratingScore = c.rating / 5;
  return distScore * 0.5 + ratingScore * 0.3 + c.acceptance_rate * 0.2;
}

/**
 * The booking's local calendar day, weekday and wall-clock time in Europe/London.
 *
 * Separated from the DB query so the date arithmetic can be tested: it has to cope
 * with BST/GMT and with a UTC instant that lands on the previous or next London day,
 * where a naive getDay() would match the wrong availability_slots row.
 */
export function bookingLocalSlot(scheduledAt: string): {
  dateStr: string;
  timeStr: string;
  weekday: number;
} {
  const when = new Date(scheduledAt);
  // en-CA yields ISO YYYY-MM-DD; h23 yields HH:MM:SS, which compares correctly
  // against a Postgres `time` rendered as text.
  const dateStr = when.toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
  const timeStr = when.toLocaleTimeString('en-GB', {
    timeZone: 'Europe/London',
    hourCycle: 'h23',
  });
  // availability_slots.weekday is 0=Sunday, matching getUTCDay() on the local date.
  const weekday = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  return { dateStr, timeStr, weekday };
}

async function onlineSet(db: SupabaseClient, ids: string[]): Promise<Set<string>> {
  const cached: string[] = [];
  const misses: string[] = [];
  for (const id of ids) {
    const ok = await getCached<string>(providerOnlineKey(id));
    if (ok === '1') cached.push(id);
    else misses.push(id);
  }
  if (!misses.length) return new Set(cached);

  const { data: profiles } = await db
    .from('profiles')
    .select('id, is_online')
    .in('id', misses);
  for (const p of profiles ?? []) {
    if (p.is_online) {
      cached.push(p.id);
      await setCached(providerOnlineKey(p.id), '1', TTL.ONLINE_STATUS);
    }
  }
  return new Set(cached);
}

/**
 * P3b staleness rules (provider poor-network plan).
 *
 * A pin older than LOCATION_MAX_AGE_MS says where the provider WAS: ranking on
 * it sends offers to someone two towns away. Treat it as unknown (neutral
 * default distance), never as a position.
 *
 * A provider whose app has not checked in (heartbeat or status change) for
 * LIVENESS_WINDOW_MS is treated as unavailable: "online" was set once, but
 * nothing says they are still there. The provider app heartbeats every 10 min
 * while open, so reopening the app restores eligibility at once. A provider
 * with no last_seen_at at all (legacy rows) keeps the old behaviour.
 */
export const LOCATION_MAX_AGE_MS = 2 * 60 * 60 * 1000;
export const LIVENESS_WINDOW_MS = 3 * 60 * 60 * 1000;

export function isFreshFix(
  row: { recorded_at?: string | null; updated_at?: string | null },
  now: number = Date.now(),
): boolean {
  const at = Date.parse(row.recorded_at ?? row.updated_at ?? '');
  return Number.isFinite(at) && now - at <= LOCATION_MAX_AGE_MS;
}

export function isLive(lastSeenAt: string | null | undefined, now: number = Date.now()): boolean {
  if (!lastSeenAt) return true;
  const at = Date.parse(lastSeenAt);
  return !Number.isFinite(at) || now - at <= LIVENESS_WINDOW_MS;
}

async function locationMap(db: SupabaseClient, ids: string[]): Promise<Map<string, { lat: number; lng: number }>> {
  const map = new Map<string, { lat: number; lng: number }>();
  const misses: string[] = [];
  for (const id of ids) {
    const loc = await getCached<{ lat: number; lng: number }>(providerLocKey(id));
    if (loc) map.set(id, loc);
    else misses.push(id);
  }
  if (misses.length) {
    const { data: locs } = await db
      .from('provider_location')
      .select('provider_id, lat, lng, updated_at, recorded_at')
      .in('provider_id', misses);
    for (const l of locs ?? []) {
      // Stale pin = unknown position (the Redis copy above is at most
      // TTL.PROVIDER_LOC old, so it is always fresh).
      if (!isFreshFix(l as { recorded_at?: string | null; updated_at?: string | null })) continue;
      map.set(l.provider_id, { lat: l.lat, lng: l.lng });
      await setCached(providerLocKey(l.provider_id), { lat: l.lat, lng: l.lng }, TTL.PROVIDER_LOC);
    }
  }
  return map;
}

/**
 * Rank by score, then pull preferred_provider_id to the front if still eligible.
 * Soft signal only — unavailable preferred providers are skipped, not forced.
 */
export function rankCandidates(
  candidates: Candidate[],
  preferredProviderId: string | null | undefined,
  limit = 20,
): Candidate[] {
  const sorted = [...candidates].sort((a, b) => score(b) - score(a));
  if (!preferredProviderId) return sorted.slice(0, limit);
  const preferred = sorted.find((c) => c.provider_id === preferredProviderId);
  if (!preferred) return sorted.slice(0, limit);
  return [preferred, ...sorted.filter((c) => c.provider_id !== preferredProviderId)].slice(
    0,
    limit,
  );
}

/** Providers over the cash-commission debt cap, given the cap and the balances. Pure. */
export function overDebtCap(
  capPence: number,
  balances: Array<{ provider_id: string; owed_pence: number | string }>,
): Set<string> {
  if (!(capPence > 0)) return new Set();
  return new Set(balances.filter((b) => Number(b.owed_pence) > capPence).map((b) => b.provider_id));
}

/**
 * Providers who must not be offered THIS booking because it is a cash job and they
 * already owe more than platform_settings.cash_commission.debt_cap_pence. Card jobs
 * are never blocked — with set-off on they are how the debt gets paid down.
 * Off (empty) while the cap is 0, and fails open: a broken read must not stop matching.
 */
async function cashBlockedProviders(db: SupabaseClient, bookingId: string): Promise<Set<string>> {
  try {
    const { data: booking } = await db.from('bookings').select('payment_method').eq('id', bookingId).single();
    if ((booking as { payment_method?: string } | null)?.payment_method !== 'cash') return new Set();
    const { data: setting } = await db
      .from('platform_settings')
      .select('value')
      .eq('key', 'cash_commission')
      .maybeSingle();
    const cap = Number((setting?.value as { debt_cap_pence?: unknown } | null)?.debt_cap_pence ?? 0);
    if (!(cap > 0)) return new Set();
    const { data: balances, error } = await db.rpc('provider_ledger_balances');
    if (error) throw error;
    return overDebtCap(cap, (balances ?? []) as Array<{ provider_id: string; owed_pence: number }>);
  } catch (err) {
    console.error('[matching] cash debt cap check failed, not blocking', bookingId, err instanceof Error ? err.message : err);
    return new Set();
  }
}

export async function findCandidates(
  db: SupabaseClient,
  bookingId: string,
): Promise<Candidate[]> {
  const { data: booking, error: bErr } = await db
    .from('bookings')
    .select(
      'id, category_id, address_id, scheduled_at, preferred_provider_id, addresses!inner(lat,lng)',
    )
    .eq('id', bookingId)
    .single();
  if (bErr || !booking) throw bErr ?? new Error('booking_not_found');

  const addr = (booking as any).addresses;
  // Was `?? 51.5074 / ?? -0.1278` — Charing Cross. A booking with no coordinates
  // did not fail to match, it matched against central London: distance is 50% of
  // the score, so a Manchester customer got London-ranked providers and nothing
  // logged it. Addresses are geocoded on save (lib/ensure-coords.ts) and the
  // existing rows are backfilled, so this is unreachable — which is the point.
  // Refusing loudly beats inventing a location.
  if (typeof addr?.lat !== 'number' || typeof addr?.lng !== 'number') {
    throw new Error('booking_address_not_geocoded');
  }
  const lat: number = addr.lat;
  const lng: number = addr.lng;

  const { data: services } = await db
    .from('provider_services')
    .select('provider_id, profiles!inner(id,is_online,rating_avg,acceptance_rate,kyc_status,last_seen_at)')
    .eq('category_id', (booking as any).category_id)
    .eq('is_active', true);

  if (!services?.length) return [];

  const ids = services.map((s) => s.provider_id);

  const [online, locMap] = await Promise.all([
    onlineSet(db, ids),
    locationMap(db, ids),
  ]);

  const { data: prevOffers } = await db
    .from('booking_offers')
    .select('provider_id')
    .eq('booking_id', bookingId);
  const seen = new Set(prevOffers?.map((o) => o.provider_id) ?? []);

  const cashBlocked = await cashBlockedProviders(db, bookingId);

  const candidates: Candidate[] = [];
  for (const s of services) {
    const p: any = s.profiles;
    if (!online.has(s.provider_id) || p.kyc_status !== 'approved') continue;
    if (cashBlocked.has(s.provider_id)) continue;
    if (!isLive(p.last_seen_at)) continue; // silent too long: not really online
    if (seen.has(s.provider_id)) continue;
    const loc = locMap.get(s.provider_id);
    const distance_km = loc ? haversineKm(lat, lng, loc.lat, loc.lng) : 10;
    candidates.push({
      provider_id: s.provider_id,
      distance_km,
      rating: Number(p.rating_avg ?? 0),
      acceptance_rate: Number(p.acceptance_rate ?? 1),
    });
  }

  const available = await filterByAvailability(
    db,
    candidates,
    (booking as any).scheduled_at,
  );

  const trained = await filterByTrainingEligibility(
    db,
    available,
    bookingId,
    (booking as any).category_id,
  );

  // Both filters run before the cap so a fully-booked or untrained top 20 cannot
  // hide providers further down who are actually able to take the job.
  return rankCandidates(trained, (booking as any).preferred_provider_id);
}

/**
 * Drop candidates who have not completed the category's gating training.
 *
 * Without this the cascade offered gated-category jobs to untrained providers, who
 * could not accept (`training_required` at the accept boundary) — and both declining
 * and letting the offer expire count against acceptance_rate (0003_triggers), 20% of
 * their matching score. A gated category with no trained providers burned
 * OFFER_TTL × cascade depth of dead offers before reaching unmatched.
 *
 * The observation metric moves with the decision: one `offer.blocked_training` event
 * per skipped provider, stage 'candidate_filter', so the observation window still
 * measures how much demand training gates are holding back — without creating offers
 * nobody can act on. The accept-path check stays as defence in depth (an offer
 * created before eligibility changed) and reports stage 'accept'.
 */
async function filterByTrainingEligibility(
  db: SupabaseClient,
  candidates: Candidate[],
  bookingId: string,
  categoryId: string | null | undefined,
): Promise<Candidate[]> {
  if (!categoryId || !candidates.length) return candidates;

  const { data: items } = await db
    .from('training_items')
    .select('id, category_id, is_mandatory, gates_category, pass_score')
    .eq('is_active', true)
    .eq('category_id', categoryId)
    .eq('gates_category', true);
  if (!items?.length) return candidates;

  const ids = candidates.map((c) => c.provider_id);
  const { data: completions } = await db
    .from('provider_training_completions')
    .select('provider_id, item_id, score')
    .in('provider_id', ids);

  const byProvider = new Map<string, { item_id: string; score: number | null }[]>();
  for (const c of completions ?? []) {
    const list = byProvider.get(c.provider_id) ?? [];
    list.push({ item_id: c.item_id, score: c.score });
    byProvider.set(c.provider_id, list);
  }

  const eligible: Candidate[] = [];
  const blocked: Candidate[] = [];
  for (const c of candidates) {
    if (isCategoryTrainingEligible(categoryId, items, byProvider.get(c.provider_id) ?? [])) {
      eligible.push(c);
    } else {
      blocked.push(c);
    }
  }

  // track() swallows its own failures, so a broken analytics path cannot stall matching.
  await Promise.all(
    blocked.map((b) =>
      track(db, b.provider_id, {
        type: 'offer.blocked_training',
        payload: {
          booking_id: bookingId,
          provider_id: b.provider_id,
          category_id: categoryId,
          stage: 'candidate_filter',
        },
      }),
    ),
  );

  return eligible;
}

/**
 * Drop candidates who are on time off, or whose working hours do not cover the
 * booking slot.
 *
 * This lived only in the Deno `match-cascade` edge function, so it applied when the
 * cron expired an offer but not when createBooking, a decline, or a UI-triggered
 * expiry cascaded — those paths call this engine directly and offered work to
 * providers who were on holiday or off shift.
 */
async function filterByAvailability(
  db: SupabaseClient,
  candidates: Candidate[],
  scheduledAt: string | null,
): Promise<Candidate[]> {
  if (!scheduledAt || !candidates.length) return candidates;

  const { dateStr, timeStr, weekday } = bookingLocalSlot(scheduledAt);

  const ids = candidates.map((c) => c.provider_id);
  const [{ data: offs }, { data: slots }] = await Promise.all([
    db
      .from('time_off')
      .select('provider_id')
      .in('provider_id', ids)
      .lte('start_date', dateStr)
      .gte('end_date', dateStr),
    db
      .from('availability_slots')
      .select('provider_id, weekday, start_time, end_time')
      .in('provider_id', ids),
  ]);

  const away = new Set((offs ?? []).map((o: any) => o.provider_id));
  const hasSlots = new Set((slots ?? []).map((s: any) => s.provider_id));
  const fits = new Set(
    (slots ?? [])
      .filter(
        (s: any) =>
          s.weekday === weekday && s.start_time <= timeStr && s.end_time >= timeStr,
      )
      .map((s: any) => s.provider_id),
  );

  // ponytail: no slots defined = always available; flip to opt-in once every
  // provider has set their hours, otherwise new providers get zero work.
  return candidates.filter(
    (c) =>
      !away.has(c.provider_id) &&
      (!hasSlots.has(c.provider_id) || fits.has(c.provider_id)),
  );
}

/**
 * Aikido 9.7: a card booking is offered to providers only once it is paid. A wallet-covered
 * card booking gets a 'succeeded' payment row at creation, so it passes straight through.
 * The webhook's payment_intent.succeeded is what dispatches an unpaid one later.
 * Mirrored in supabase/functions/match-cascade/cascade.ts (isDispatchable).
 */
export async function isBookingDispatchable(db: SupabaseClient, bookingId: string): Promise<boolean> {
  const { data: booking, error } = await db.from('bookings').select('payment_method').eq('id', bookingId).maybeSingle();
  if (error) throw error;
  if (!booking || booking.payment_method !== 'card') return true;
  const { count, error: payErr } = await db
    .from('payments')
    .select('id', { count: 'exact', head: true })
    .eq('booking_id', bookingId)
    .eq('status', 'succeeded');
  if (payErr) throw payErr;
  return (count ?? 0) > 0;
}

export async function sendNextOffer(db: SupabaseClient, bookingId: string) {
  if (!(await isBookingDispatchable(db, bookingId))) return null;
  const locked = await acquireLock(bookingLockKey(bookingId));
  if (!locked) return null;
  try {
    const candidates = await findCandidates(db, bookingId);
    if (!candidates.length) {
      const { data: unmatched } = await db
        .from('bookings')
        .update({ status: 'unmatched' })
        .eq('id', bookingId)
        // Only from pending_match: `.neq('unmatched')` also turned a booking that
        // was assigned or cancelled meanwhile into "unmatched".
        .eq('status', 'pending_match')
        .select('id, customer_id, provider_id')
        .maybeSingle();
      if (unmatched) {
        await appendBookingStatus({
          booking_id: unmatched.id,
          customer_id: unmatched.customer_id,
          provider_id: unmatched.provider_id,
          status: 'unmatched',
          actor_id: null,
          actor_role: 'system',
          source: 'matching',
        });
      }
      await clearActiveOffer(bookingId);
      return null;
    }
    const next = candidates[0];

    const { count } = await db
      .from('booking_offers')
      .select('id', { count: 'exact', head: true })
      .eq('booking_id', bookingId);

    const respondsBy = new Date(Date.now() + OFFER_TTL_SECONDS * 1000).toISOString();

    const { data: offer, error } = await db
      .from('booking_offers')
      .insert({
        booking_id: bookingId,
        provider_id: next.provider_id,
        rank: (count ?? 0) + 1,
        responds_by: respondsBy,
        status: 'pending',
      })
      .select()
      .single();
    if (error) throw error;

    await setActiveOffer(
      bookingId,
      { offer_id: offer.id, provider_id: next.provider_id, rank: offer.rank },
      OFFER_TTL_SECONDS,
    );

    // Title gives the list human context; the label map is only a fallback.
    const { data: meta } = await db
      .from('bookings')
      .select('price_pence, category:service_categories(name)')
      .eq('id', bookingId)
      .maybeSingle();
    const categoryName = (meta as any)?.category?.name as string | undefined;
    const title = categoryName
      ? `New job offer — ${categoryName}, £${((meta?.price_pence ?? 0) / 100).toFixed(2)}`
      : undefined;

    await db.from('notifications').insert({
      profile_id: next.provider_id,
      type: 'offer.new',
      payload: { booking_id: bookingId, offer_id: offer.id, responds_by: respondsBy, title },
    });
    return offer;
  } finally {
    await releaseLock(bookingLockKey(bookingId));
  }
}

export async function respondToOffer(
  db: SupabaseClient,
  params: {
    offerId: string;
    providerId: string;
    accept: boolean;
    declineReason?: string;
  },
) {
  const { offerId, providerId, accept, declineReason } = params;
  // Lock the offer to prevent concurrent accept/decline races
  const offerLockKey = `lock:offer:${offerId}`;
  const locked = await acquireLock(offerLockKey);
  if (!locked) throw new Error('offer_locked');
  // Set only on a successful accept; the email goes out after the lock drops.
  let emailBookingId: string | null = null;
  try {
    const { data: offer, error } = await db
      .from('booking_offers')
      .select('*')
      .eq('id', offerId)
      .single();
    if (error || !offer) throw error ?? new Error('offer_not_found');
    if (offer.provider_id !== providerId) throw new Error('forbidden');
    const bookingId = offer.booking_id;
    if (offer.status !== 'pending') {
      // A retry after a lost response must report what actually happened, not
      // "no longer pending": otherwise a provider who WON the job is told they
      // lost it. Accepted = this provider's accept landed; the booking check
      // also covers an accept whose offer-row update never ran.
      if (accept && (offer.status === 'accepted' || (await isAssignedTo(db, bookingId, providerId)))) {
        return { result: 'accepted' as const, bookingId, duplicate: true as const };
      }
      if (!accept && offer.status === 'declined') {
        return { result: 'declined' as const, next: null, bookingId, duplicate: true as const };
      }
      throw new Error('offer_no_longer_pending');
    }
    // A late ACCEPT is still honoured when the booking is unassigned — the
    // assignment update below is guarded by provider_id is null, so there is no
    // double-book risk, and rejecting it here silently stranded bookings as
    // "unmatched" when no cascade tick was running to route a replacement.
    if (!accept && new Date(offer.responds_by) < new Date()) {
      await db
        .from('booking_offers')
        .update({ status: 'expired', responded_at: new Date().toISOString() })
        .eq('id', offerId)
        // Same guard as the other offer writes: never overwrite a concurrent accept.
        .eq('status', 'pending');
      const next = await sendNextOffer(db, offer.booking_id);
      return { result: 'expired' as const, next, bookingId };
    }

    if (accept) {
      const { data: bookingMeta } = await db
        .from('bookings')
        .select('id, category_id')
        .eq('id', offer.booking_id)
        .maybeSingle();
      const training = await loadCategoryTrainingEligibility(
        db,
        providerId,
        bookingMeta?.category_id,
      );
      if (!training.eligible) {
        throw new Error(training.message ?? 'training_required');
      }

      // Claim through the RPC rather than a bare compare-and-swap: it takes a
      // per-provider advisory lock and re-checks for a real interval overlap against the
      // provider's live jobs (using each booking's duration, not a flat window), so a
      // provider holding two overlapping offers cannot accept both. The CAS on
      // `provider_id is null` still lives inside the RPC.
      const { data: claimed, error: assignError } = await db.rpc('claim_booking_for_provider', {
        p_booking_id: offer.booking_id,
        p_provider_id: providerId,
      });
      if (assignError) {
        if (String(assignError.message ?? '').includes('provider_schedule_conflict')) {
          // Resolve the offer instead of leaving it pending. Left pending, the booking sat
          // idle until responds_by lapsed and only then re-dispatched, and the resulting
          // 'expired' counted against the provider's acceptance_rate — punishing them for
          // a collision the platform detected. 'schedule_conflict' is treated as a system
          // decline by recompute_acceptance (202608080006), so it is rate-neutral.
          await db
            .from('booking_offers')
            .update({
              status: 'declined',
              responded_at: new Date().toISOString(),
              decline_reason: 'schedule_conflict',
              // The rate-neutral marker is this column, not decline_reason: that field is
              // free-form client input and a provider could otherwise forge the reason to
              // make every decline free (202608080007).
              resolved_by_system: true,
            })
            .eq('id', offerId)
            .eq('status', 'pending');
          await clearActiveOffer(offer.booking_id);
          // Cascading must not mask the conflict. sendNextOffer throws on a candidate
          // lookup or offer-insert failure, and that would replace the typed 409 with a
          // raw Postgres message shown to the provider.
          try {
            await sendNextOffer(db, offer.booking_id);
          } catch (cascadeErr) {
            console.error(
              '[matching] cascade after schedule conflict failed',
              cascadeErr instanceof Error ? cascadeErr.message : cascadeErr,
            );
          }
          throw new Error('provider_schedule_conflict');
        }
        throw assignError;
      }
      const assigned = Array.isArray(claimed) ? claimed[0] : claimed;
      if (!assigned && (await isAssignedTo(db, offer.booking_id, providerId))) {
        // An earlier attempt claimed the booking but died before marking the
        // offer accepted. The claim RPC now sees provider_id set and returns
        // nothing — that is this provider's own win, not "taken by other".
        await db
          .from('booking_offers')
          .update({ status: 'accepted', responded_at: new Date().toISOString() })
          .eq('id', offerId)
          .eq('status', 'pending');
        await clearActiveOffer(offer.booking_id);
        return { result: 'accepted' as const, bookingId, duplicate: true as const };
      }
      if (!assigned) {
        // The provider did accept — another provider simply won the race. Tagged so
        // recompute_acceptance treats it as a system outcome rather than a missed offer.
        await db
          .from('booking_offers')
          .update({
            status: 'expired',
            responded_at: new Date().toISOString(),
            decline_reason: 'taken_by_other',
            resolved_by_system: true,
          })
          .eq('id', offerId)
          .eq('status', 'pending');
        return { result: 'expired' as const, next: null, bookingId };
      }
      await db
        .from('booking_offers')
        .update({ status: 'accepted', responded_at: new Date().toISOString() })
        .eq('id', offerId)
        .eq('status', 'pending');
      await clearActiveOffer(offer.booking_id);
      await appendBookingStatus({
        booking_id: assigned.id,
        customer_id: assigned.customer_id,
        provider_id: assigned.provider_id,
        status: 'assigned',
        actor_id: providerId,
        actor_role: 'provider',
        source: 'offer',
      });
      if (assigned.customer_id) {
        await db.from('notifications').insert({
          profile_id: assigned.customer_id,
          type: 'booking.matched',
          payload: { booking_id: offer.booking_id, provider_id: providerId },
        });
      }
      // Sent from the finally block, after the offer lock is released — an
      // assignment email is two DB round-trips plus an HTTPS call to Resend,
      // and none of that should extend the lock hold on a hot accept path.
      emailBookingId = offer.booking_id;
      return { result: 'accepted' as const, bookingId };
    }

    await db
      .from('booking_offers')
      .update({
        status: 'declined',
        responded_at: new Date().toISOString(),
        decline_reason: declineReason ?? null,
      })
      .eq('id', offerId);
    const next = await sendNextOffer(db, offer.booking_id);
    return { result: 'declined' as const, next, bookingId };
  } finally {
    await releaseLock(offerLockKey);
    if (emailBookingId) {
      // The claim is already committed. An email problem must never surface as
      // a failed accept, so it is logged and swallowed — emailBookingAssigned
      // catches internally, this guard covers the call boundary.
      try {
        await emailBookingAssigned(db, emailBookingId);
      } catch (emailErr) {
        console.error(
          '[matching] assignment email failed',
          emailErr instanceof Error ? emailErr.message : emailErr,
        );
      }
    }
  }
}

/** True when the booking is already assigned to this provider. */
async function isAssignedTo(db: SupabaseClient, bookingId: string, providerId: string) {
  const { data } = await db
    .from('bookings')
    .select('provider_id')
    .eq('id', bookingId)
    .maybeSingle();
  return data?.provider_id === providerId;
}

/**
 * Grace after responds_by before a client-triggered expiry wins. On a slow link
 * the provider's accept can still be in flight when their countdown hits zero;
 * a late accept is honoured by respondToOffer, so expiry must not race it.
 */
export const OFFER_EXPIRY_GRACE_MS = 10_000;

export async function expireOfferIfStale(
  db: SupabaseClient,
  offerId: string,
) {
  // Same lock as respondToOffer: an expiry must never interleave with an
  // accept of the same offer. Busy = an accept/decline is running; it settles
  // the offer, so there is nothing for us to do.
  const offerLockKey = `lock:offer:${offerId}`;
  if (!(await acquireLock(offerLockKey))) return { changed: false };
  try {
    const { data: offer } = await db
      .from('booking_offers')
      .select('id, booking_id, status, responds_by')
      .eq('id', offerId)
      .single();
    if (!offer || offer.status !== 'pending') return { changed: false };
    if (new Date(offer.responds_by).getTime() + OFFER_EXPIRY_GRACE_MS > Date.now()) {
      return { changed: false };
    }
    // Compare-and-swap on 'pending': without the status guard this could
    // overwrite an offer that was accepted between the read and the write.
    const { data: expired } = await db
      .from('booking_offers')
      .update({ status: 'expired', responded_at: new Date().toISOString() })
      .eq('id', offerId)
      .eq('status', 'pending')
      .select('id');
    if (!expired?.length) return { changed: false };
    await sendNextOffer(db, offer.booking_id);
    return { changed: true };
  } finally {
    await releaseLock(offerLockKey);
  }
}

