// Supabase Edge Function: match-cascade
// Triggered by:
//   - On booking insert (via DB webhook → /functions/v1/match-cascade)
//   - Scheduled (cron) to expire stale offers
//
// Deploy: supabase functions deploy match-cascade --no-verify-jwt
// Cron:   `* * * * *` (every minute) — see migration 202607220004.

// @ts-expect-error Deno globals
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
// @ts-expect-error
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
// @ts-expect-error
import { Redis } from 'https://esm.sh/@upstash/redis@1.34.0';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const REDIS_URL = Deno.env.get('UPSTASH_REDIS_REST_URL')!;
const REDIS_TOKEN = Deno.env.get('UPSTASH_REDIS_REST_TOKEN')!;
const EDGE_FUNCTION_SECRET = Deno.env.get('EDGE_FUNCTION_SECRET') ?? '';
const OFFER_TTL = 90;

const db = createClient(SUPABASE_URL, SERVICE, {
  auth: { persistSession: false },
});
const redis = new Redis({ url: REDIS_URL, token: REDIS_TOKEN });

serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!isAuthorized(req)) return json({ error: 'unauthorized' }, 401);

  const url = new URL(req.url);
  const mode = url.searchParams.get('mode') ?? 'tick';

  if (mode === 'kickoff') {
    const { booking_id } = await req.json();
    await sendNext(booking_id);
    return new Response('ok');
  }

  // Tick: expire stale offers + cascade.
  const now = new Date().toISOString();
  const { data: stale } = await db
    .from('booking_offers')
    .select('id, booking_id')
    .eq('status', 'pending')
    .lt('responds_by', now);

  let expired = 0;
  for (const offer of stale ?? []) {
    const { data: claimed } = await db
      .from('booking_offers')
      .update({ status: 'expired', responded_at: now })
      .eq('id', offer.id)
      .eq('status', 'pending')
      .lt('responds_by', now)
      .select('id')
      .maybeSingle();
    if (!claimed) continue;

    expired += 1;
    await sendNext(offer.booking_id);
  }

  return json({ expired });
});

async function onlineSet(ids: string[]): Promise<Set<string>> {
  const online: string[] = [];
  const misses: string[] = [];
  for (const id of ids) {
    const ok = await redis.get(`provider:online:${id}`);
    if (ok === '1') online.push(id);
    else misses.push(id);
  }
  if (!misses.length) return new Set(online);

  const { data: profiles } = await db
    .from('profiles')
    .select('id, is_online')
    .in('id', misses);
  for (const p of profiles ?? []) {
    if (p.is_online) {
      online.push(p.id);
      await redis.setex(`provider:online:${p.id}`, 60, '1');
    }
  }
  return new Set(online);
}

async function locationMap(ids: string[]): Promise<Map<string, { lat: number; lng: number }>> {
  const map = new Map<string, { lat: number; lng: number }>();
  const misses: string[] = [];
  for (const id of ids) {
    const raw = await redis.get<{ lat: number; lng: number }>(`provider:loc:${id}`);
    if (raw) map.set(id, raw);
    else misses.push(id);
  }
  if (misses.length) {
    const { data: locs } = await db
      .from('provider_location')
      .select('provider_id, lat, lng, updated_at, recorded_at')
      .in('provider_id', misses);
    for (const l of locs ?? []) {
      // Stale pin = unknown position (neutral distance), as in the app matcher.
      const at = Date.parse(l.recorded_at ?? l.updated_at ?? '');
      if (!Number.isFinite(at) || Date.now() - at > LOCATION_MAX_AGE_MS) continue;
      map.set(l.provider_id, { lat: l.lat, lng: l.lng });
      await redis.setex(`provider:loc:${l.provider_id}`, 300, { lat: l.lat, lng: l.lng });
    }
  }
  return map;
}

// Mirrors packages/domain matching-engine.ts (isLive, filterByAvailability,
// bookingLocalSlot); Deno can't import the workspace package. Keep them in step.
const LOCATION_MAX_AGE_MS = 2 * 60 * 60 * 1000;
const LIVENESS_WINDOW_MS = 3 * 60 * 60 * 1000;

function isLive(lastSeenAt: string | null | undefined): boolean {
  if (!lastSeenAt) return true;
  const at = Date.parse(lastSeenAt);
  return !Number.isFinite(at) || Date.now() - at <= LIVENESS_WINDOW_MS;
}

/** Providers on time off, or with working hours that don't cover the slot (London time). */
async function unavailableSet(ids: string[], scheduledAt: string | null): Promise<Set<string>> {
  if (!scheduledAt || !ids.length) return new Set();
  const when = new Date(scheduledAt);
  const dateStr = when.toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
  const timeStr = when.toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hourCycle: 'h23' });
  const weekday = new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // 0 = Sunday, as stored

  const [{ data: offs }, { data: slots }] = await Promise.all([
    db.from('time_off').select('provider_id').in('provider_id', ids).lte('start_date', dateStr).gte('end_date', dateStr),
    db.from('availability_slots').select('provider_id, weekday, start_time, end_time').in('provider_id', ids),
  ]);
  const out = new Set<string>((offs ?? []).map((o: any) => o.provider_id));
  const hasSlots = new Set((slots ?? []).map((s: any) => s.provider_id));
  const fits = new Set(
    (slots ?? [])
      .filter((s: any) => s.weekday === weekday && s.start_time <= timeStr && s.end_time >= timeStr)
      .map((s: any) => s.provider_id),
  );
  // ponytail: no slots = always available (same as the app matcher).
  for (const id of hasSlots) if (!fits.has(id)) out.add(id);
  return out;
}

async function acquireLock(key: string, ttl = 5): Promise<boolean> {
  const ok = await redis.set(key, '1', { nx: true, ex: ttl });
  return ok === 'OK';
}

async function releaseLock(key: string) {
  await redis.del(key);
}

async function sendNext(bookingId: string) {
  const lockKey = `lock:booking:${bookingId}`;
  const locked = await acquireLock(lockKey);
  if (!locked) return;

  try {
    const { data: booking } = await db
      .from('bookings')
      .select('id, category_id, address_id, scheduled_at, addresses!inner(lat,lng)')
      .eq('id', bookingId)
      // Only a booking still looking for a provider gets a new offer — never a cancelled,
      // assigned or unmatched one whose last offer just expired.
      .eq('status', 'pending_match')
      .maybeSingle();
    if (!booking) return;
    // No Charing Cross fallback (audit #11): an ungeocoded booking ranked against central
    // London. The app matcher refuses it (findCandidates); here that means unmatched so an
    // admin assigns it, rather than a cron throw that strands it with no live offer.
    const lat = (booking as any).addresses?.lat;
    const lng = (booking as any).addresses?.lng;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      console.error('match-cascade: booking_address_not_geocoded', bookingId);
      await db.from('bookings').update({ status: 'unmatched' }).eq('id', bookingId).eq('status', 'pending_match');
      return;
    }

    const { data: services } = await db
      .from('provider_services')
      .select('provider_id, profiles!inner(id,rating_avg,acceptance_rate,kyc_status,is_blocked,registration_completed,last_seen_at)')
      .eq('category_id', (booking as any).category_id)
      .eq('is_active', true);
    if (!services?.length) {
      // Only a booking still looking for a provider may become unmatched; never
      // overwrite a concurrent accept, admin assign or cancel.
      await db.from('bookings').update({ status: 'unmatched' }).eq('id', bookingId).eq('status', 'pending_match');
      return;
    }

    const ids = services.map((s: any) => s.provider_id);
    const [online, locMap, unavailable] = await Promise.all([
      onlineSet(ids),
      locationMap(ids),
      unavailableSet(ids, (booking as any).scheduled_at),
    ]);

    // Check for category training gating requirements
    const { data: gatingItems } = await db
      .from('training_items')
      .select('id, pass_score')
      .eq('category_id', (booking as any).category_id)
      .eq('is_active', true)
      .eq('gates_category', true);

    const eligibleProviders = new Set<string>();
    if (gatingItems && gatingItems.length > 0) {
      const itemIds = gatingItems.map((item: any) => item.id);
      const { data: completions } = await db
        .from('provider_training_completions')
        .select('provider_id, item_id, score')
        .in('provider_id', ids)
        .in('item_id', itemIds);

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

    const { data: prev } = await db
      .from('booking_offers')
      .select('provider_id')
      .eq('booking_id', bookingId);
    const seen = new Set((prev ?? []).map((o: any) => o.provider_id));

    const cands = (services as any[])
      .filter((s: any) => {
        const pid = s.profiles?.id ?? s.provider_id;
        const isTrainingOk = !gatingItems?.length || eligibleProviders.has(s.provider_id);
        return (
          online.has(pid) &&
          isLive(s.profiles?.last_seen_at) &&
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
      // Only a booking still looking for a provider may become unmatched; never
      // overwrite a concurrent accept, admin assign or cancel.
      await db.from('bookings').update({ status: 'unmatched' }).eq('id', bookingId).eq('status', 'pending_match');
      return;
    }

    const { count } = await db
      .from('booking_offers')
      .select('id', { count: 'exact', head: true })
      .eq('booking_id', bookingId);

    const respondsBy = new Date(Date.now() + OFFER_TTL * 1000).toISOString();
    const { data: offer, error } = await db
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

    await redis.setex(`offer:active:${bookingId}`, OFFER_TTL, {
      offer_id: offer.id,
      provider_id: cands[0].id,
      rank: (count ?? 0) + 1,
    });

    await db.from('notifications').insert({
      profile_id: cands[0].id,
      type: 'offer.new',
      payload: { booking_id: bookingId, offer_id: offer.id, responds_by: respondsBy },
    });
  } finally {
    await releaseLock(lockKey);
  }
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

// Constant-time string compare: no early exit on first mismatch, so a remote
// timing side-channel cannot guess the secret byte-by-byte. Lengths are folded
// into the accumulator so different-length inputs still take the same path.
function timingSafeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const max = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < max; i++) {
    diff |= a.charCodeAt(i % a.length) ^ b.charCodeAt(i % b.length);
  }
  return diff === 0;
}

function isAuthorized(req: Request): boolean {
  const secret = req.headers.get('x-edge-function-secret') ?? '';
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  // Service-role-as-bearer is kept for manual/legacy invocation (pg_net triggers
  // send EDGE_FUNCTION_SECRET); both branches compare in constant time.
  return Boolean(
    (EDGE_FUNCTION_SECRET &&
      (timingSafeEqual(secret, EDGE_FUNCTION_SECRET) ||
        timingSafeEqual(bearer, EDGE_FUNCTION_SECRET))) ||
      (SERVICE && timingSafeEqual(bearer, SERVICE)),
  );
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
