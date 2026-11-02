import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl, signInWithTestOtp } from '../../../test-support/local-supabase';

// provider_job_events (20260909020000) is the offline-replay dedupe key for the
// provider app. Service-role only: the two job routes are the sole writers and
// nothing in the client apps reads it. This suite proves the grant model the
// migration and seed.sql both state, and the primary-key dedupe the routes rely on.

const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

const PROVIDER_APPROVED = 'a0000000-0000-4000-8000-000000000001';
const PROVIDER_PHONE = '447700900001';
const CUSTOMER = 'a0000000-0000-4000-8000-000000000003';
const ADDRESS = 'c1000000-0000-4000-8000-000000000001';
const PROVIDER_SERVICE = 'd1000000-0000-4000-8000-000000000001';

async function localSupabaseReachable(): Promise<boolean> {
  if (!ANON_KEY || !SERVICE_KEY) return false;
  try {
    const res = await fetch(`${LOCAL_URL}/auth/v1/health`, {
      headers: { apikey: ANON_KEY },
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const reachable = await localSupabaseReachable();

describe.skipIf(!reachable)('provider_job_events grants + dedupe (local Supabase)', () => {
  let admin: SupabaseClient;
  let authed: SupabaseClient;
  let bookingId: string;
  const eventId = crypto.randomUUID();
  const ids: string[] = [eventId];

  beforeAll(async () => {
    admin = createClient(LOCAL_URL, SERVICE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    authed = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await signInWithTestOtp(authed, `+${PROVIDER_PHONE}`);

    // Any booking the seeded provider owns will do as the FK target.
    const { data } = await admin
      .from('bookings')
      .select('id')
      .eq('provider_id', PROVIDER_APPROVED)
      .limit(1)
      .maybeSingle();
    if (data?.id) {
      bookingId = data.id;
    } else {
      const { data: fallback } = await admin.from('bookings').select('id').limit(1).single();
      bookingId = fallback!.id;
    }
  });

  afterAll(async () => {
    await admin.from('provider_job_events').delete().in('client_event_id', ids);
    await authed.auth.signOut({ scope: 'local' }).catch(() => {});
  });

  it('service role can insert and read a claim', async () => {
    const { error } = await admin.from('provider_job_events').insert({
      client_event_id: eventId,
      booking_id: bookingId,
      provider_id: PROVIDER_APPROVED,
      status: 'on_the_way',
      occurred_at: new Date().toISOString(),
    });
    expect(error).toBeNull();
    const { data } = await admin
      .from('provider_job_events')
      .select('client_event_id, status')
      .eq('client_event_id', eventId)
      .maybeSingle();
    expect(data?.status).toBe('on_the_way');
  });

  it('a duplicate client_event_id is a unique violation (23505)', async () => {
    const { error } = await admin.from('provider_job_events').insert({
      client_event_id: eventId,
      booking_id: bookingId,
      provider_id: PROVIDER_APPROVED,
      status: 'arrived',
      occurred_at: new Date().toISOString(),
    });
    expect(error?.code).toBe('23505');
  });

  it('an authenticated provider can neither read nor insert', async () => {
    const { data, error: readError } = await authed
      .from('provider_job_events')
      .select('client_event_id')
      .eq('client_event_id', eventId);
    // No grant: PostgREST answers 42501 (with RLS alone it would be an empty array).
    void data;
    expect(readError?.code).toBe('42501');

    const id = crypto.randomUUID();
    ids.push(id);
    const { error: insertError } = await authed.from('provider_job_events').insert({
      client_event_id: id,
      booking_id: bookingId,
      provider_id: PROVIDER_APPROVED,
      status: 'arrived',
      occurred_at: new Date().toISOString(),
    });
    expect(insertError?.code).toBe('42501');
  });
});

// apply_provider_job_event (20261102090000) is the server half of the offline
// outbox: the provider app replays a queued event with the same
// client_event_id until the server confirms it, so the RPC has to apply an
// event exactly once even when the replay and the original delivery race.
//
// The property under test is not "the second call errors" — it is that the
// booking ends up in the target status exactly once, one event row exists,
// and the loser is told duplicate:true so the client can drop the entry
// instead of retrying forever.
describe.skipIf(!reachable)('apply_provider_job_event idempotency (local Supabase)', () => {
  let admin: SupabaseClient;
  let categoryId: string;
  const createdBookings: string[] = [];

  beforeAll(async () => {
    admin = createClient(LOCAL_URL, SERVICE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await admin
      .from('provider_services')
      .select('category_id')
      .eq('id', PROVIDER_SERVICE)
      .single();
    if (error) throw error;
    categoryId = (data as any).category_id;
  });

  afterEach(async () => {
    if (createdBookings.length) {
      // provider_job_events.booking_id cascades, so the event rows go too.
      await admin.from('bookings').delete().in('id', createdBookings);
      createdBookings.length = 0;
    }
  });

  // A booking already owned by the provider and sitting at 'assigned', which
  // is the state the 'on_the_way' swipe starts from.
  //
  // The slot is far in the future on purpose: bookings_no_provider_overlap
  // (202608080003) is an exclusion constraint over the provider's live
  // bookings, and the seeded rows sit within now+2d. The wide random offset
  // (plus milliseconds) keeps parallel runs of this suite from colliding with
  // each other or tripping the booking dedupe index.
  async function makeAssignedBooking(): Promise<string> {
    const offsetMs =
      (60 * 24 * 240 + Math.floor(Math.random() * 240 * 1440)) * 60_000 +
      Math.floor(Math.random() * 60_000);
    const scheduledAt = new Date(Date.now() + offsetMs).toISOString();
    const { data, error } = await admin
      .from('bookings')
      .insert({
        customer_id: CUSTOMER,
        provider_id: PROVIDER_APPROVED,
        category_id: categoryId,
        provider_service_id: PROVIDER_SERVICE,
        address_id: ADDRESS,
        scheduled_at: scheduledAt,
        status: 'assigned',
        price_pence: 4500,
        vat_pence: 900,
        total_pence: 5400,
        payment_method: 'card',
      })
      .select('id')
      .single();
    if (error) throw error;
    createdBookings.push((data as any).id);
    return (data as any).id;
  }

  function applyEvent(bookingId: string, clientEventId: string, status: string) {
    return admin.rpc('apply_provider_job_event', {
      p_booking_id: bookingId,
      p_provider_id: PROVIDER_APPROVED,
      p_status: status,
      p_client_event_id: clientEventId,
    });
  }

  it('applies a duplicated client_event_id exactly once', async () => {
    const booking = await makeAssignedBooking();
    const clientEventId = crypto.randomUUID();

    // Two deliveries of the same event, in parallel: the outbox replaying a
    // request whose response was lost while the original is still in flight.
    const [first, second] = await Promise.all([
      applyEvent(booking, clientEventId, 'on_the_way'),
      applyEvent(booking, clientEventId, 'on_the_way'),
    ]);

    expect(first.error).toBeNull();
    expect(second.error).toBeNull();

    const results = [first.data, second.data].map((d) => d as any);
    const applied = results.filter((r) => r?.duplicate === false);
    const duplicates = results.filter((r) => r?.duplicate === true);
    expect(applied).toHaveLength(1);
    expect(duplicates).toHaveLength(1);

    // Both callers see the same final row, so whichever one the client treats
    // as authoritative it ends up with 'on_the_way'.
    for (const result of results) {
      expect(result.booking.status).toBe('on_the_way');
      expect(result.booking.id).toBe(booking);
    }

    const { data: events } = await admin
      .from('provider_job_events')
      .select('client_event_id, booking_id, status')
      .eq('client_event_id', clientEventId);
    expect(events).toHaveLength(1);
    expect((events as any)[0].status).toBe('on_the_way');

    const { data: row } = await admin
      .from('bookings')
      .select('status')
      .eq('id', booking)
      .single();
    expect((row as any).status).toBe('on_the_way');
  });

  it('reports duplicate:true for a replay of an event that already landed', async () => {
    const booking = await makeAssignedBooking();
    const clientEventId = crypto.randomUUID();

    const applied = await applyEvent(booking, clientEventId, 'on_the_way');
    expect(applied.error).toBeNull();
    expect((applied.data as any).duplicate).toBe(false);

    // The lost-response case: the client never saw the first answer.
    const replay = await applyEvent(booking, clientEventId, 'on_the_way');
    expect(replay.error).toBeNull();
    expect((replay.data as any).duplicate).toBe(true);
    expect((replay.data as any).booking.status).toBe('on_the_way');

    const { data: events } = await admin
      .from('provider_job_events')
      .select('client_event_id')
      .eq('client_event_id', clientEventId);
    expect(events).toHaveLength(1);
  });

  it('rolls the reservation back when the transition is rejected', async () => {
    const booking = await makeAssignedBooking();
    const clientEventId = crypto.randomUUID();

    // 'completed' is not reachable from 'assigned'.
    const rejected = await applyEvent(booking, clientEventId, 'completed');
    expect(rejected.error?.message ?? '').toContain('invalid_status_transition');

    // The failed attempt must not have burnt the id: the provider can retry
    // the same event id with a valid target and it must still apply.
    const retried = await applyEvent(booking, clientEventId, 'on_the_way');
    expect(retried.error).toBeNull();
    expect((retried.data as any).duplicate).toBe(false);

    const { data: events } = await admin
      .from('provider_job_events')
      .select('client_event_id')
      .eq('client_event_id', clientEventId);
    expect(events).toHaveLength(1);
  });

  it('refuses an event id that was already used for another booking', async () => {
    const booking = await makeAssignedBooking();
    const other = await makeAssignedBooking();
    const clientEventId = crypto.randomUUID();

    expect((await applyEvent(booking, clientEventId, 'on_the_way')).error).toBeNull();

    const mismatch = await applyEvent(other, clientEventId, 'on_the_way');
    expect(mismatch.error?.message ?? '').toContain('client_event_scope_mismatch');
  });

  it('reports duplicate:true if the booking has already passed the target status', async () => {
    const booking = await makeAssignedBooking();
    const event1 = crypto.randomUUID();
    const event2 = crypto.randomUUID();

    // 1. Advance to on_the_way
    const res1 = await applyEvent(booking, event1, 'on_the_way');
    expect(res1.error).toBeNull();
    expect((res1.data as any).duplicate).toBe(false);

    // 2. Advance to arrived
    const res2 = await applyEvent(booking, event2, 'arrived');
    expect(res2.error).toBeNull();
    expect((res2.data as any).duplicate).toBe(false);
    expect((res2.data as any).booking.status).toBe('arrived');

    // 3. Replay on_the_way when booking is already at arrived -> must report duplicate:true
    const event3 = crypto.randomUUID();
    const replayPassed = await applyEvent(booking, event3, 'on_the_way');
    expect(replayPassed.error).toBeNull();
    expect((replayPassed.data as any).duplicate).toBe(true);
    expect((replayPassed.data as any).booking.status).toBe('arrived');
  });

  // Regression: raising on a wrong code rolled back verify_booking_start_code's
  // attempt_count increment, so max_attempts never tripped (unlimited guesses).
  it('keeps the attempt count on a wrong start code and frees the event id', async () => {
    const booking = await makeAssignedBooking();
    expect((await applyEvent(booking, crypto.randomUUID(), 'on_the_way')).error).toBeNull();
    expect((await applyEvent(booking, crypto.randomUUID(), 'arrived')).error).toBeNull();

    const { error: codeError } = await admin.from('booking_start_codes').upsert({
      booking_id: booking,
      customer_id: CUSTOMER,
      code: '1234',
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      attempt_count: 0,
      consumed_at: null,
    });
    expect(codeError).toBeNull();

    const clientEventId = crypto.randomUUID();
    const wrong = await admin.rpc('apply_provider_job_event', {
      p_booking_id: booking,
      p_provider_id: PROVIDER_APPROVED,
      p_status: 'in_progress',
      p_client_event_id: clientEventId,
      p_start_code: '9999',
    });
    expect(wrong.error).toBeNull();
    expect((wrong.data as any).error).toBe('invalid_start_code');

    const { data: code } = await admin
      .from('booking_start_codes')
      .select('attempt_count, consumed_at')
      .eq('booking_id', booking)
      .single();
    expect((code as any).attempt_count).toBe(1);
    expect((code as any).consumed_at).toBeNull();

    // Same event id, corrected code: must apply, not come back as duplicate.
    const right = await admin.rpc('apply_provider_job_event', {
      p_booking_id: booking,
      p_provider_id: PROVIDER_APPROVED,
      p_status: 'in_progress',
      p_client_event_id: clientEventId,
      p_start_code: '1234',
    });
    expect(right.error).toBeNull();
    expect((right.data as any).duplicate).toBe(false);
    expect((right.data as any).booking.status).toBe('in_progress');
  });
});
