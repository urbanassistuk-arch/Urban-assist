import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';

// PR11: every promo rule lives inside redeem_promo_code; the ledger makes
// per-user limits real; release gives the slot back; a capped code never
// oversells under concurrency. All through the service role (CI stack).
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

// Seeded customers (0003 has bookings; 0005/0006/0007/0008 are spare).
const C_WITH_BOOKINGS = 'a0000000-0000-4000-8000-000000000003';
const SPARE = [
  'a0000000-0000-4000-8000-000000000005',
  'a0000000-0000-4000-8000-000000000006',
  'a0000000-0000-4000-8000-000000000007',
  'a0000000-0000-4000-8000-000000000008',
];
// Resolved from the seeded catalogue at run time: category ids are not fixed uuids.
let CLEANING = '';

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

describe.skipIf(!reachable)('promo rules + ledger (PR11)', () => {
  let service: SupabaseClient;
  const codes: string[] = [];
  const stamp = Date.now().toString(36).toUpperCase();

  async function makeCode(fields: Record<string, unknown>) {
    const code = `T${stamp}${codes.length}`;
    const { data, error } = await service
      .from('promo_codes')
      .insert({ code, discount_type: 'percent', discount_value: 10, ...fields })
      .select('id, code')
      .single();
    if (error) throw error;
    codes.push(data.id);
    return data as { id: string; code: string };
  }
  const redeem = (code: string, customer: string, subtotal = 5000, category: string | null = null) =>
    service.rpc('redeem_promo_code', {
      p_code: code,
      p_customer_id: customer,
      p_subtotal_pence: subtotal,
      p_category_id: category,
    });

  beforeAll(() => {
    service = createClient(LOCAL_URL, SERVICE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  });

  afterAll(async () => {
    if (codes.length) await service.from('promo_codes').delete().in('id', codes); // redemptions cascade
  });

  it('applies caps, windows, minimum order and category scope', async () => {
    const capped = await makeCode({ max_discount_pence: 300 });
    const r1 = await redeem(capped.code, SPARE[0], 5000);
    expect(r1.error).toBeNull();
    expect(r1.data?.[0]?.discount_pence).toBe(300); // 10% of £50 = £5, capped at £3

    const scheduled = await makeCode({ starts_at: new Date(Date.now() + 86_400_000).toISOString() });
    expect((await redeem(scheduled.code, SPARE[0])).data).toEqual([]);

    const archived = await makeCode({ is_active: false });
    expect((await redeem(archived.code, SPARE[0])).data).toEqual([]);

    const minimum = await makeCode({ min_order_pence: 10_000 });
    expect((await redeem(minimum.code, SPARE[0], 5000)).data).toEqual([]);
    expect((await redeem(minimum.code, SPARE[0], 10_000)).data?.length).toBe(1);

    CLEANING = (await service.from('service_categories').select('id').eq('slug', 'cleaning').single()).data!.id;
    const scoped = await makeCode({ category_id: CLEANING });
    expect((await redeem(scoped.code, SPARE[1], 5000, '00000000-0000-4000-8000-000000000000')).data).toEqual([]);
    expect((await redeem(scoped.code, SPARE[1], 5000, CLEANING)).data?.length).toBe(1);
  });

  it('enforces per-customer limits and first-booking-only, and release gives the slot back', async () => {
    const once = await makeCode({ per_user_limit: 1 });
    const first = await redeem(once.code, SPARE[2]);
    expect(first.data?.length).toBe(1);
    expect((await redeem(once.code, SPARE[2])).data).toEqual([]); // same customer again
    expect((await redeem(once.code, SPARE[3])).data?.length).toBe(1); // another customer is fine

    const { error: relErr } = await service.rpc('release_promo_code', {
      p_redemption_id: first.data![0].redemption_id,
    });
    expect(relErr).toBeNull();
    expect((await redeem(once.code, SPARE[2])).data?.length).toBe(1); // slot returned
    const { data: row } = await service.from('promo_codes').select('redemption_count').eq('id', once.id).single();
    expect(row?.redemption_count).toBe(2);

    const firstOnly = await makeCode({ first_booking_only: true });
    expect((await redeem(firstOnly.code, C_WITH_BOOKINGS)).data).toEqual([]);
  });

  it('never oversells a capped code under concurrent redeems', async () => {
    const single = await makeCode({ max_redemptions: 1 });
    const results = await Promise.all(SPARE.map((c) => redeem(single.code, c)));
    const won = results.filter((r) => (r.data?.length ?? 0) === 1);
    expect(won.length).toBe(1);
    const { data: row } = await service.from('promo_codes').select('redemption_count').eq('id', single.id).single();
    expect(row?.redemption_count).toBe(1);
    const { count } = await service
      .from('promo_redemptions')
      .select('id', { count: 'exact', head: true })
      .eq('promo_code_id', single.id);
    expect(count).toBe(1);
  });

  it('keeps redeem/release off the client keys', async () => {
    const anon = createClient(LOCAL_URL, ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const r = await anon.rpc('redeem_promo_code', {
      p_code: 'WELCOME10',
      p_customer_id: SPARE[0],
      p_subtotal_pence: 1000,
    });
    expect(r.error?.code).toBe('42501');
    const rel = await anon.rpc('release_promo_code', { p_redemption_id: crypto.randomUUID() });
    expect(rel.error?.code).toBe('42501');
  });
});
