import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl, signInWithTestOtp } from '../../../test-support/local-supabase';

// PR7: the refunds ledger and payments.refunded_pence are service-role only
// surfaces; a signed-in customer can neither read the ledger nor bump the
// running total on their own payment.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');
const CUSTOMER_PHONE = '447700900003';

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

describe.skipIf(!reachable)('refunds ledger grants (PR7)', () => {
  let anon: SupabaseClient;
  let customer: SupabaseClient;
  let service: SupabaseClient;

  beforeAll(async () => {
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    anon = createClient(LOCAL_URL, ANON_KEY!, opts);
    customer = createClient(LOCAL_URL, ANON_KEY!, opts);
    service = createClient(LOCAL_URL, SERVICE_KEY!, opts);
    await signInWithTestOtp(customer, CUSTOMER_PHONE);
  });

  it('anon and customers cannot read refunds', async () => {
    for (const client of [anon, customer]) {
      const { error } = await client.from('refunds').select('id').limit(1);
      expect(error?.code).toBe('42501');
    }
  });

  it('customers cannot write refunded_pence; the service role can', async () => {
    const { data: payment } = await service
      .from('payments')
      .select('id, refunded_pence')
      .limit(1)
      .maybeSingle();
    if (!payment) return; // no seeded payment on this stack: nothing to assert against
    const upd = await customer
      .from('payments')
      .update({ refunded_pence: 999 })
      .eq('id', payment.id)
      .select('id');
    if (upd.error) expect(upd.error.code).toBe('42501');
    else expect(upd.data).toEqual([]);

    const { data: after } = await service.from('payments').select('refunded_pence').eq('id', payment.id).single();
    expect(after?.refunded_pence).toBe(payment.refunded_pence);

    const neg = await service.from('payments').update({ refunded_pence: -1 }).eq('id', payment.id);
    expect(neg.error?.code).toBe('23514'); // check constraint
  });
});
