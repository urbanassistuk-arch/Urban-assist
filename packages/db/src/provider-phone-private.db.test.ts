import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl, signInWithTestOtp } from '../../../test-support/local-supabase';

// Audit #9: any signed-in user could harvest every provider's phone number through
// "read provider public fields" (RLS cannot filter columns; the authenticated grant
// included phone). phone left the grant in 20261114130000; a user's own number comes
// from my_profile_phone().
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

// Seeded customer (…0003) and approved provider (…0001).
const CUSTOMER_PHONE = '447700900003';
const CUSTOMER_ID = 'a0000000-0000-4000-8000-000000000003';
const PROVIDER_ID = 'a0000000-0000-4000-8000-000000000001';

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

describe.skipIf(!reachable)('provider phone numbers are private', () => {
  let customer: SupabaseClient;
  let service: SupabaseClient;

  beforeAll(async () => {
    service = createClient(LOCAL_URL, SERVICE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    customer = createClient(LOCAL_URL, ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    await signInWithTestOtp(customer, CUSTOMER_PHONE);
  });

  afterAll(async () => {
    await customer?.auth.signOut({ scope: 'local' });
  });

  it("a customer cannot read a provider's phone (or anyone's, via PostgREST)", async () => {
    const { data, error } = await customer
      .from('profiles')
      .select('full_name, phone')
      .eq('id', PROVIDER_ID);
    expect(data).toBeNull();
    expect(error?.code).toBe('42501');
  });

  it('the public provider fields are still readable', async () => {
    const { data, error } = await customer.from('profiles').select('full_name, rating_avg').eq('id', PROVIDER_ID).maybeSingle();
    expect(error).toBeNull();
    expect(data).not.toBeNull();
  });

  it('my_profile_phone returns the caller’s own number only', async () => {
    const { data: own } = await service.from('profiles').select('phone').eq('id', CUSTOMER_ID).single();
    const { data, error } = await customer.rpc('my_profile_phone');
    expect(error).toBeNull();
    expect(data).toBe((own as { phone: string | null }).phone);
  });

  it('anon cannot call my_profile_phone', async () => {
    const anon = createClient(LOCAL_URL, ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await anon.rpc('my_profile_phone');
    expect(error).not.toBeNull();
  });
});
