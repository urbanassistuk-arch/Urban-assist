import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';

// Cash-commission receivable (20261116090000) and its set-off against card payouts
// (20261116090100): the completion trigger accrues the debt, claim_booking_payout nets
// it, clamp_payout_offset gives it back after a refund.
//
// Every ledger row here belongs to a borrowed seed profile no other suite touches. The
// set-off setting is global while a test has it switched on, and the sibling payout
// suites assert exact amounts for the seed provider — so that provider must never carry
// a debt. Borrowed rather than created: other suites count profiles mid-run.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

const SEED_PROVIDER = 'a0000000-0000-4000-8000-000000000001';
const provider = 'a0000000-0000-4000-8000-000000000009';
const CUSTOMER = 'a0000000-0000-4000-8000-000000000003';
const ADDRESS = 'c1000000-0000-4000-8000-000000000001';
const CATEGORY_ID = 'e1000000-0000-4000-8000-000000000011';
const SERVICE_ID = 'd1000000-0000-4000-8000-000000000011';
const PRICE = 20_000;
const OWED = 17_500; // 12.5% commission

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

describe.skipIf(!reachable)('cash-commission set-off against card payouts', () => {
  let admin: SupabaseClient;
  const created: string[] = [];
  let slot = 60 * 24 * 220;

  const setSetoff = async (bps: number) => {
    const { error } = await admin
      .from('platform_settings')
      .upsert({ key: 'cash_commission', value: { setoff_bps: bps, debt_cap_pence: 0 }, is_public: false });
    if (error) throw error;
  };
  const owe = async (pence: number) => {
    const { error } = await admin
      .from('provider_ledger')
      .insert({ provider_id: provider, kind: 'adjustment', amount_pence: pence });
    if (error) throw error;
  };
  const balance = async () =>
    Number((await admin.rpc('provider_ledger_balances', { p_provider_id: provider })).data?.[0]?.owed_pence ?? 0);
  const claim = (bookingId: string) => admin.rpc('claim_booking_payout', { p_booking_id: bookingId });
  const payout = async (bookingId: string) =>
    (await admin.from('payouts').select('amount_pence, offset_pence, status').eq('booking_id', bookingId).single()).data;

  const cardBooking = () => booking('card', 'completed');

  async function booking(method: 'card' | 'cash', status: 'completed' | 'in_progress'): Promise<string> {
    slot += 500;
    const { data, error } = await admin
      .from('bookings')
      .insert({
        customer_id: CUSTOMER,
        provider_id: provider,
        category_id: CATEGORY_ID,
        provider_service_id: SERVICE_ID,
        address_id: ADDRESS,
        scheduled_at: new Date(Date.now() + slot * 60_000).toISOString(),
        status,
        completed_at: new Date().toISOString(),
        price_pence: PRICE,
        vat_pence: 0,
        total_pence: PRICE,
        payment_method: method,
      })
      .select('id')
      .single();
    if (error) throw error;
    const id = (data as { id: string }).id;
    created.push(id);
    const { error: payErr } = await admin.from('payments').insert({
      booking_id: id,
      method,
      stripe_payment_intent_id: `pi_test_setoff_${id}`,
      amount_pence: PRICE,
      vat_pence: 0,
      status: 'succeeded',
    });
    if (payErr) throw payErr;
    return id;
  }

  beforeAll(async () => {
    admin = createClient(LOCAL_URL, SERVICE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

    // The claim only needs the booking's provider to have a Connect account.
    const { error: profErr } = await admin
      .from('profiles')
      .update({ stripe_account_id: 'acct_local_setoff_test' })
      .eq('id', provider);
    if (profErr) throw profErr;

    const { error: catErr } = await admin
      .from('service_categories')
      .upsert({ id: CATEGORY_ID, slug: 'cash-setoff-test', name: 'Cash set-off test category' });
    if (catErr) throw catErr;
    // The seed provider owns the service row; only the booking's provider_id matters to the claim.
    const { error: svcErr } = await admin.from('provider_services').upsert({
      id: SERVICE_ID,
      provider_id: SEED_PROVIDER,
      category_id: CATEGORY_ID,
      title: 'Cash set-off test service',
      price_pence: PRICE,
      duration_mins: 60,
      is_active: true,
    });
    if (svcErr) throw svcErr;
    const { error: ruleErr } = await admin
      .from('commission_rules')
      .upsert({ category_id: CATEGORY_ID, rate_bps: 1250 }, { onConflict: 'category_id' });
    if (ruleErr) throw ruleErr;
  });

  afterEach(async () => {
    await setSetoff(0);
    await admin.from('provider_ledger').delete().eq('provider_id', provider);
    if (!created.length) return;
    await admin.from('payouts').delete().in('booking_id', created);
    await admin.from('payments').delete().in('booking_id', created);
    await admin.from('bookings').delete().in('id', created);
    created.length = 0;
  });

  afterAll(async () => {
    if (!admin) return;
    await admin.from('commission_rules').delete().eq('category_id', CATEGORY_ID);
    await admin.from('provider_services').delete().eq('id', SERVICE_ID);
    await admin.from('service_categories').delete().eq('id', CATEGORY_ID);
    await admin.from('profiles').update({ stripe_account_id: null }).eq('id', provider);
  });

  // A cash job reaching 'completed' accrues what the provider holds beyond their
  // card-equivalent net — on completion, not on the "cash collected" tap.
  it('accrues cash debt once on completion; card jobs accrue nothing', async () => {
    const complete = (id: string) => admin.from('bookings').update({ status: 'completed' }).eq('id', id);
    const ledgerFor = async (id: string) =>
      (await admin.from('provider_ledger').select('kind, amount_pence, provider_id').eq('booking_id', id)).data;

    const cash = await booking('cash', 'in_progress');
    // £200 + £40 VAT, £10 of it paid from wallet credit → the provider is handed £230.
    const priced = await admin
      .from('bookings')
      .update({ vat_pence: 4_000, total_pence: 24_000, wallet_applied_pence: 1_000 })
      .eq('id', cash);
    expect(priced.error).toBeNull();
    expect((await complete(cash)).error).toBeNull();
    // Card-equivalent net is £175, so £230 − £175 = £55 is owed:
    // commission £25 + VAT £40 − wallet £10.
    expect(await ledgerFor(cash)).toEqual([{ kind: 'cash_commission', amount_pence: 5_500, provider_id: provider }]);

    // A second accrual for the same booking is refused, not a double charge.
    const dup = await admin
      .from('provider_ledger')
      .insert({ provider_id: provider, booking_id: cash, kind: 'cash_commission', amount_pence: 5_500 });
    expect(dup.error?.code).toBe('23505');

    const card = await booking('card', 'in_progress');
    expect((await complete(card)).error).toBeNull();
    expect(await ledgerFor(card)).toEqual([]);
  });

  it('ships dark: with setoff_bps 0 a debt changes no payout', async () => {
    await owe(3_000);
    const res = await claim(await cardBooking());
    expect(res.error).toBeNull();
    expect(res.data?.[0]?.amount_pence).toBe(OWED);
    expect(await balance()).toBe(3_000);
  });

  it('nets the debt out of the payout and records both sides', async () => {
    await setSetoff(5_000);
    await owe(3_000);
    const booking = await cardBooking();
    const res = await claim(booking);
    expect(res.error).toBeNull();
    expect(res.data?.[0]?.amount_pence).toBe(OWED - 3_000);
    expect(await payout(booking)).toMatchObject({ amount_pence: OWED - 3_000, offset_pence: 3_000 });
    expect(await balance()).toBe(0);
  });

  it('never takes more than the configured share, so a transfer is never zero', async () => {
    await setSetoff(5_000);
    await owe(50_000);
    const booking = await cardBooking();
    const res = await claim(booking);
    expect(res.data?.[0]?.amount_pence).toBe(OWED / 2);
    expect(await payout(booking)).toMatchObject({ offset_pence: OWED / 2 });
    expect(await balance()).toBe(50_000 - OWED / 2);
  });

  it('two bookings claimed in parallel settle the debt once, not twice', async () => {
    await setSetoff(5_000);
    await owe(3_000);
    const [a, b] = [await cardBooking(), await cardBooking()];
    const [ra, rb] = await Promise.all([claim(a), claim(b)]);
    expect(ra.error).toBeNull();
    expect(rb.error).toBeNull();
    const offsets = ((await payout(a))?.offset_pence ?? 0) + ((await payout(b))?.offset_pence ?? 0);
    expect(offsets).toBe(3_000);
    expect((ra.data?.[0]?.amount_pence ?? 0) + (rb.data?.[0]?.amount_pence ?? 0)).toBe(2 * OWED - 3_000);
    expect(await balance()).toBe(0);
  });

  it('a re-claimed failed payout is not charged a second time', async () => {
    await setSetoff(5_000);
    await owe(3_000);
    const booking = await cardBooking();
    await claim(booking);
    await admin.from('payouts').update({ status: 'failed', lease_expires_at: null }).eq('booking_id', booking);
    await owe(4_000); // new debt since the first claim must wait for the next booking

    const again = await claim(booking);
    expect(again.error).toBeNull();
    expect(again.data?.[0]?.amount_pence).toBe(OWED - 3_000);
    expect(await balance()).toBe(4_000);
  });

  it('a full refund puts the whole offset back on the ledger, exactly once', async () => {
    await setSetoff(5_000);
    await owe(3_000);
    const booking = await cardBooking();
    await claim(booking);
    await admin.from('payouts').update({ status: 'paid', lease_expires_at: null }).eq('booking_id', booking);
    await admin.from('payments').update({ status: 'refunded', refunded_pence: PRICE }).eq('booking_id', booking);

    expect((await admin.rpc('clamp_payout_offset', { p_booking_id: booking })).data).toBe(0);
    expect((await admin.rpc('clamp_payout_offset', { p_booking_id: booking })).data).toBe(0);
    expect(await payout(booking)).toMatchObject({ offset_pence: 0, amount_pence: OWED - 3_000 });
    expect(await balance()).toBe(3_000);
  });

  it('a partial refund keeps only the offset the booking can still carry', async () => {
    await setSetoff(5_000);
    await owe(8_000);
    const booking = await cardBooking();
    await claim(booking);
    await admin.from('payouts').update({ status: 'paid', lease_expires_at: null }).eq('booking_id', booking);
    // 80% refunded → entitlement falls to 12.5%-net of £40 = £35.
    await admin.from('payments').update({ refunded_pence: 16_000 }).eq('booking_id', booking);

    expect((await admin.rpc('clamp_payout_offset', { p_booking_id: booking })).data).toBe(3_500);
    expect(await balance()).toBe(8_000 - 3_500);
  });
});
