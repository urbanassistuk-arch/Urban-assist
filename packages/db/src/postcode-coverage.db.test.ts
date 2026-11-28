import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';
import fixtures from '../../utils/src/postcode-fixtures.json';

// PR4 + boundary-safe matching (20261128120000): pins public.postcode_matches_pattern
// and public.is_postcode_covered to seeded reality and to get_assignment_candidates,
// so the funnel gate can never disagree with the matcher. Seed truth (supabase/seed.sql):
//   - approved provider a0…01 covers N1, PO1, PO14 (cleaning); pending-KYC a0…02 covers SW9.
//   - address c1…01 is N1 0PQ; c1…02 is SW9 6DE.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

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

describe.skipIf(!reachable)('is_postcode_covered', () => {
  let anon: SupabaseClient;
  let service: SupabaseClient;
  let cleaningId: string;
  let n1BookingId: string;
  let sw9BookingId: string;

  beforeAll(async () => {
    anon = createClient(LOCAL_URL, ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    service = createClient(LOCAL_URL, SERVICE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

    const { data: cat, error: catErr } = await service
      .from('service_categories')
      .select('id')
      .eq('slug', 'cleaning')
      .single();
    if (catErr) throw catErr;
    cleaningId = cat.id as string;

    // One seeded booking per postcode, both in the cleaning category (the seed
    // fans bookings out across categories; pin the category explicitly).
    const { data: n1, error: n1Err } = await service
      .from('bookings')
      .select('id')
      .eq('address_id', 'c1000000-0000-4000-8000-000000000001')
      .eq('category_id', cleaningId)
      .limit(1)
      .maybeSingle();
    if (n1Err) throw n1Err;
    if (!n1) throw new Error('seed N1 cleaning booking missing');
    n1BookingId = n1.id as string;

    const { data: sw9, error: sw9Err } = await service
      .from('bookings')
      .select('id')
      .eq('address_id', 'c1000000-0000-4000-8000-000000000002')
      .eq('category_id', cleaningId)
      .limit(1)
      .maybeSingle();
    if (sw9Err) throw sw9Err;
    if (!sw9) throw sw9Err ?? new Error('seed SW9 cleaning booking missing');
    sw9BookingId = sw9.id as string;
  });

  it('covers the seeded N1 postcode (anon role — proves the grant)', async () => {
    const { data, error } = await anon.rpc('is_postcode_covered', { p_postcode: 'N1 0PQ' });
    if (error) throw error;
    expect(data).toBe(true);
  });

  it('does not count the pending-KYC provider covering SW9', async () => {
    const { data, error } = await anon.rpc('is_postcode_covered', { p_postcode: 'SW9 1AA' });
    if (error) throw error;
    expect(data).toBe(false);
  });

  it('does not cover a nonsense postcode', async () => {
    const { data, error } = await anon.rpc('is_postcode_covered', { p_postcode: 'ZZ99 9ZZ' });
    if (error) throw error;
    expect(data).toBe(false);
  });

  it('is category-scoped: N1 holds for cleaning', async () => {
    const { data, error } = await anon.rpc('is_postcode_covered', {
      p_postcode: 'N1 0PQ',
      p_category_id: cleaningId,
    });
    if (error) throw error;
    expect(data).toBe(true);
  });

  it('agrees with get_assignment_candidates on seeded bookings', async () => {
    const { data: n1Rows, error: n1Err } = await service.rpc('get_assignment_candidates', {
      p_booking_id: n1BookingId,
    });
    if (n1Err) throw n1Err;
    expect((n1Rows ?? []).length).toBeGreaterThanOrEqual(1);

    const { data: sw9Rows, error: sw9Err } = await service.rpc('get_assignment_candidates', {
      p_booking_id: sw9BookingId,
    });
    if (sw9Err) throw sw9Err;
    expect(sw9Rows ?? []).toEqual([]);
  });

  it('matches the shared TS/SQL postcode fixture table verbatim', async () => {
    for (const { postcode, pattern, expected } of fixtures) {
      const { data, error } = await service.rpc('postcode_matches_pattern', {
        p_postcode: postcode as string,
        p_pattern: pattern as string,
      });
      if (error) throw error;
      expect(data, `SQL postcode_matches_pattern(${JSON.stringify(postcode)}, ${JSON.stringify(pattern)})`).toBe(expected);
    }
  });

  it('covers seeded Portsmouth (PO1) and Fareham (PO14) without prefix bleed', async () => {
    for (const [postcode, expected] of [
      ['PO1 2AB', true],
      ['PO14 1AA', true],
      ['PO11 0AA', false],
      ['PO19 1AA', false],
    ] as const) {
      const { data, error } = await anon.rpc('is_postcode_covered', { p_postcode: postcode });
      if (error) throw error;
      expect(data, `is_postcode_covered(${postcode})`).toBe(expected);
    }
  });

  it('does not bleed PO3 (Portsmouth) into PO30 (Isle of Wight)', async () => {
    const { data: inserted, error: insErr } = await service
      .from('provider_service_areas')
      .insert({
        provider_id: 'a0000000-0000-4000-8000-000000000001',
        category_id: cleaningId,
        postcode_pattern: 'PO3',
      })
      .select('id')
      .single();
    if (insErr) throw insErr;

    try {
      const { data: po3, error: po3Err } = await anon.rpc('is_postcode_covered', { p_postcode: 'PO3 5AA' });
      if (po3Err) throw po3Err;
      expect(po3).toBe(true);

      const { data: po30, error: po30Err } = await anon.rpc('is_postcode_covered', { p_postcode: 'PO30 1AA' });
      if (po30Err) throw po30Err;
      expect(po30).toBe(false);
    } finally {
      await service.from('provider_service_areas').delete().eq('id', inserted.id);
    }
  });
});
