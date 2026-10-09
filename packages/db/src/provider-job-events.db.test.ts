import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
