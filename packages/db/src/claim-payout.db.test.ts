import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  commissionResolver,
  loadCommissionTable,
  splitCommission,
} from '../../../apps/provider/lib/provider-data';
import { payoutEntitlementPence } from '../../domain/src/pricing/services/payout-entitlement';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';

// Locks the money maths of claim_booking_payout against drift: commission-net amounts
// (202607210006), the card-only eligibility gate (202608030011 — cash used to pay out
// twice), and the lease/CAS that stops two releases paying one booking.
//
// Runs on its own category + provider_service so the non-zero commission rule set here
// cannot leak into the sibling db suites that assume the seeded 0 bps default on
// 'cleaning' while measuring get_admin_financial_dashboard deltas.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

// Provider/customer/address come from supabase/seed.sql; category and service are ours.
const PROVIDER = 'a0000000-0000-4000-8000-000000000001';
const CUSTOMER = 'a0000000-0000-4000-8000-000000000003';
const ADDRESS = 'c1000000-0000-4000-8000-000000000001';
const CATEGORY_ID = 'e1000000-0000-4000-8000-000000000001';
// Deliberately gets NO commission_rules row — exercises the fallback branch of
// commission_bps() against the JS resolver.
const CATEGORY_ID_NO_RULE = 'e1000000-0000-4000-8000-000000000002';
const SERVICE_ID = 'd1000000-0000-4000-8000-000000000002';
const RATE_BPS = 1250;
const PRICE = 20000;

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

describe.skipIf(!reachable)('claim_booking_payout money maths', () => {
  let admin: SupabaseClient;
  const created: string[] = [];
  // Far-future slots keep these completed fixtures clear of the seed's live bookings
  // under the provider-overlap exclusion constraint.
  let slot = 60 * 24 * 150;

  async function deleteFixtures() {
    if (!created.length) return;
    await admin.from('payouts').delete().in('booking_id', created);
    await admin.from('payments').delete().in('booking_id', created);
    await admin.from('bookings').delete().in('id', created);
    created.length = 0;
  }

  beforeAll(async () => {
    admin = createClient(LOCAL_URL, SERVICE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error: catErr } = await admin.from('service_categories').upsert({
      id: CATEGORY_ID,
      slug: 'payout-maths-with-rule',
      name: 'Payout maths test category',
    });
    if (catErr) throw catErr;

    const { error: cat2Err } = await admin.from('service_categories').upsert({
      id: CATEGORY_ID_NO_RULE,
      slug: 'payout-maths-no-rule',
      name: 'Payout maths fallback category',
    });
    if (cat2Err) throw cat2Err;

    const { error: svcErr } = await admin.from('provider_services').upsert({
      id: SERVICE_ID,
      provider_id: PROVIDER,
      category_id: CATEGORY_ID,
      title: 'Payout maths test service',
      price_pence: PRICE,
      duration_mins: 60,
      is_active: true,
    });
    if (svcErr) throw svcErr;

    const { error: ruleErr } = await admin
      .from('commission_rules')
      .upsert({ category_id: CATEGORY_ID, rate_bps: RATE_BPS }, { onConflict: 'category_id' });
    if (ruleErr) throw ruleErr;
  });

  afterEach(deleteFixtures);

  afterAll(async () => {
    if (!admin) return;
    await deleteFixtures();
    // Reverse dependency order; tolerate failures so partial setup still unwinds.
    await admin.from('commission_rules').delete().eq('category_id', CATEGORY_ID);
    await admin.from('provider_services').delete().eq('id', SERVICE_ID);
    await admin.from('service_categories').delete().in('id', [CATEGORY_ID, CATEGORY_ID_NO_RULE]);
  });

  async function paidCompletedBooking(paymentMethod: 'card' | 'cash'): Promise<string> {
    slot += 500;
    const scheduledAt = new Date(Date.now() + slot * 60_000).toISOString();
    const { data, error } = await admin
      .from('bookings')
      .insert({
        customer_id: CUSTOMER,
        provider_id: PROVIDER,
        category_id: CATEGORY_ID,
        provider_service_id: SERVICE_ID,
        address_id: ADDRESS,
        scheduled_at: scheduledAt,
        status: 'completed',
        completed_at: new Date().toISOString(),
        price_pence: PRICE,
        vat_pence: 0,
        total_pence: PRICE,
        payment_method: paymentMethod,
      })
      .select('id')
      .single();
    if (error) throw error;
    const id = (data as any).id;
    created.push(id);

    const { error: payErr } = await admin.from('payments').insert({
      booking_id: id,
      method: paymentMethod,
      stripe_payment_intent_id: `pi_test_${paymentMethod}_${id}`,
      amount_pence: PRICE,
      vat_pence: 0,
      status: 'succeeded',
    });
    if (payErr) throw payErr;
    return id;
  }

  const claimPayout = (bookingId: string) =>
    admin.rpc('claim_booking_payout', { p_booking_id: bookingId });

  it('pays price_pence minus round(price × commission_bps), never gross', async () => {
    const booking = await paidCompletedBooking('card');
    const res = await claimPayout(booking);
    expect(res.error).toBeNull();

    // £200 at 12.5% → provider nets £175. The JS side of this rule lives in
    // apps/provider/lib/provider-data.ts; the parity test below proves both sides
    // compute the same money, this assertion pins the absolute figure too.
    const expectedNet = PRICE - Math.round((PRICE * RATE_BPS) / 10_000);
    expect(expectedNet).toBe(17_500);
    expect(res.data?.[0]?.amount_pence).toBe(expectedNet);

    // Cross-language drift catch: the number a provider sees in their app
    // (splitCommission over loadCommissionTable) must equal what the SQL actually
    // queues for transfer.
    const jsNet = splitCommission(PRICE, commissionResolver(await loadCommissionTable(admin))(CATEGORY_ID)).net;
    expect(jsNet).toBe(expectedNet);
    expect(res.data?.[0]?.amount_pence).toBe(jsNet);

    const { data: rows } = await admin.from('payouts').select('*').eq('booking_id', booking);
    expect(rows ?? []).toHaveLength(1);
    expect(rows?.[0]).toMatchObject({
      amount_pence: expectedNet,
      status: 'pending',
      provider_id: PROVIDER,
    });
    expect((rows?.[0] as any)?.lease_expires_at).toBeTruthy();
  });

  it('the JS commission resolver and SQL commission_bps cannot drift', async () => {
    const table = await loadCommissionTable(admin);
    const resolve = commissionResolver(table);

    const { data: sqlCategory, error: catErr } = await admin.rpc('commission_bps', {
      p_category_id: CATEGORY_ID,
    });
    expect(catErr).toBeNull();
    expect(resolve(CATEGORY_ID)).toBe(sqlCategory);
    expect(resolve(CATEGORY_ID)).toBe(RATE_BPS);

    // A category with no rule falls back identically on both sides.
    const { data: sqlFallback, error: fbErr } = await admin.rpc('commission_bps', {
      p_category_id: CATEGORY_ID_NO_RULE,
    });
    expect(fbErr).toBeNull();
    expect(resolve(CATEGORY_ID_NO_RULE)).toBe(sqlFallback);
  });

  it('never claims cash bookings, however paid they look', async () => {
    const booking = await paidCompletedBooking('cash');
    const res = await claimPayout(booking);
    expect(res.error?.message ?? '').toContain('payout_not_eligible');

    const { data: rows } = await admin.from('payouts').select('id').eq('booking_id', booking);
    expect(rows ?? []).toHaveLength(0);
  });

  it('returns processing instead of paying twice inside the lease window', async () => {
    const booking = await paidCompletedBooking('card');
    const first = await claimPayout(booking);
    expect(first.error).toBeNull();
    expect(first.data?.[0]?.claim_state).toBe('claimed');

    const second = await claimPayout(booking);
    expect(second.error).toBeNull();
    expect(second.data?.[0]?.claim_state).toBe('processing');
    expect(second.data?.[0]?.payout_id).toBe(first.data?.[0]?.payout_id);

    const { data: rows } = await admin.from('payouts').select('id').eq('booking_id', booking);
    expect(rows ?? []).toHaveLength(1);
  });

  it('reports paid on later claims once the transfer settled', async () => {
    const booking = await paidCompletedBooking('card');
    const first = await claimPayout(booking);
    expect(first.error).toBeNull();

    const { error: markErr } = await admin
      .from('payouts')
      .update({ status: 'paid' })
      .eq('booking_id', booking);
    expect(markErr).toBeNull();

    const second = await claimPayout(booking);
    expect(second.error).toBeNull();
    expect(second.data?.[0]?.claim_state).toBe('paid');
  });

  // payment-release used to take "the 50 oldest completed bookings" unfiltered, so
  // after 50 payouts it re-checked the same paid ones forever. The queue must hold
  // only payable bookings with NO payout row — and never auto-retry a failed one
  // (a "failed" row can be a transfer that went through; see the migration).
  it('payout_release_queue: payable card bookings only, and never one with a payout row', async () => {
    const queued = async () => {
      const { data, error } = await admin.rpc('payout_release_queue', { p_limit: 500 });
      expect(error).toBeNull();
      return new Set(((data ?? []) as { booking_id: string }[]).map((r) => r.booking_id));
    };

    const card = await paidCompletedBooking('card');
    const cash = await paidCompletedBooking('cash');
    let q = await queued();
    expect(q.has(card)).toBe(true);
    expect(q.has(cash)).toBe(false);

    // Claimed (pending payout) → out.
    expect((await claimPayout(card)).error).toBeNull();
    expect((await queued()).has(card)).toBe(false);

    // Failed payout → still out: retried by an admin, never automatically.
    await admin.from('payouts').update({ status: 'failed' }).eq('booking_id', card);
    expect((await queued()).has(card)).toBe(false);

    // On hold → out.
    const held = await paidCompletedBooking('card');
    await admin.from('bookings').update({ payout_held_at: new Date().toISOString(), payout_hold_reason: 'test' }).eq('id', held);
    q = await queued();
    expect(q.has(held)).toBe(false);

    // Service role only.
    const anon = createClient(LOCAL_URL, ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: anonErr } = await anon.rpc('payout_release_queue', { p_limit: 1 });
    expect(anonErr).not.toBeNull();
  });

  // Audit #3: the claim used to pay commission-net on the FULL price after a partial
  // refund (once the hold was released). It must pay the refund-aware entitlement,
  // and the JS mirror the provider/admin screens use must agree to the penny.
  it('pays the refund-aware entitlement, and JS == SQL', async () => {
    const booking = await paidCompletedBooking('card');
    await admin.from('payments').update({ refunded_pence: 5000, dispute_lost_pence: 2000 }).eq('booking_id', booking);

    const { data: sqlOwed, error: owedErr } = await admin.rpc('payout_entitlement_pence', { p_booking_id: booking });
    expect(owedErr).toBeNull();
    // £200, no VAT, £70 lost → basis £130 → minus 12.5% = £113.75.
    expect(sqlOwed).toBe(11375);
    expect(payoutEntitlementPence(PRICE, PRICE, 7000, RATE_BPS)).toBe(sqlOwed);

    const res = await claimPayout(booking);
    expect(res.error).toBeNull();
    expect(res.data?.[0]?.amount_pence).toBe(11375);
  });

  it('refuses a claim once nothing is owed (fully refunded via partials)', async () => {
    const booking = await paidCompletedBooking('card');
    await admin.from('payments').update({ refunded_pence: PRICE }).eq('booking_id', booking);
    const res = await claimPayout(booking);
    expect(res.error?.message ?? '').toContain('payout_not_eligible');
  });

  it('a won dispute clears only a dispute hold; the first hold reason is kept', async () => {
    const booking = await paidCompletedBooking('card');
    await admin.rpc('set_booking_payout_hold', { p_booking_id: booking, p_reason: 'partial_refund:5000_of_20000' });
    // A dispute arriving later must not overwrite the refund reason...
    await admin.rpc('set_booking_payout_hold', { p_booking_id: booking, p_reason: 'dispute:fraudulent' });
    const reason = async () =>
      (await admin.from('bookings').select('payout_held_at, payout_hold_reason').eq('id', booking).single()).data as any;
    expect((await reason()).payout_hold_reason).toBe('partial_refund:5000_of_20000');

    // ...so winning the dispute leaves the refund hold for admin review.
    await admin.rpc('clear_booking_payout_hold', { p_booking_id: booking, p_reason: 'dispute_closed:won', p_only_reason_prefix: 'dispute:' });
    expect((await reason()).payout_held_at).not.toBeNull();

    // The admin's manual release (no prefix) still clears any hold.
    await admin.rpc('clear_booking_payout_hold', { p_booking_id: booking, p_reason: 'admin: reviewed' });
    expect((await reason()).payout_held_at).toBeNull();
  });
});
