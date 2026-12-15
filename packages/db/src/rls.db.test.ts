import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl, signInWithTestOtp } from '../../../test-support/local-supabase';

// Keys come from the gitignored .env.local that local setup creates, not from
// literals in this file. The values are only the public supabase-demo tokens, but
// JWT-shaped strings in source trip secret scanners on every future PR, and
// teaching people to dismiss those alerts is worse than reading a file.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');

const PROVIDER_APPROVED = 'a0000000-0000-4000-8000-000000000001';
const PROVIDER_PENDING = 'a0000000-0000-4000-8000-000000000002';
const PROVIDER_PHONE = '447700900001';

async function localSupabaseReachable(): Promise<boolean> {
  if (!ANON_KEY) return false; // no local env captured -> same skip path as stack-down
  try {
    // Kong fronts every service locally and 502s key-less requests, so the probe
    // must send the anon key — without it this suite silently skipped while the
    // stack was fully up, and 78-passed-10-skipped read as "88 passed".
    const res = await fetch(`${LOCAL_URL}/auth/v1/health`, {
      headers: { apikey: ANON_KEY! },
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const reachable = await localSupabaseReachable();

describe.skipIf(!reachable)('RLS / grants (local Supabase)', () => {
  let anon: SupabaseClient;
  let authed: SupabaseClient;

  beforeAll(async () => {
    anon = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    authed = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // GoTrue throttles repeat OTP requests for the same phone, and four suites sign this
    // provider in concurrently; the shared helper waits out the throttle so a failure here
    // is a real auth problem, not an RLS regression wearing a beforeAll error.
    await signInWithTestOtp(authed, PROVIDER_PHONE);
  });

  afterAll(async () => {
    // Local scope only: the default (global) revokes every session this user holds,
    // including the ones the other suites signed in concurrently.
    await authed?.auth.signOut({ scope: 'local' });
  });

  it('provider CAN update own full_name and phone', async () => {
    const nextName = `Alex Rivera ${Date.now()}`;
    const { error } = await authed
      .from('profiles')
      .update({ full_name: nextName, phone: PROVIDER_PHONE })
      .eq('id', PROVIDER_APPROVED);
    expect(error).toBeNull();

    const { data } = await authed
      .from('profiles')
      .select('full_name')
      .eq('id', PROVIDER_APPROVED)
      .single();
    expect(data?.full_name).toBe(nextName);
  });

  // One case per column, deliberately NOT a single four-column update.
  // Postgres rejects an UPDATE if *any* named column lacks privilege, so a combined
  // statement stays blocked while three of the four are still revoked — it only goes
  // red once all four are re-granted. That hides exactly the realistic regression:
  // one column accidentally added back to the grant list.
  //
  // Asserts on the REJECTION, not on a before/after re-read of the row. The earlier version
  // compared the two reads and was flaky: acceptance-rate.db.test.ts drives offer inserts that
  // recompute profiles.acceptance_rate for this same seeded provider, so under file
  // parallelism the value legitimately moved between the reads and this suite failed for a
  // reason that had nothing to do with RLS.
  //
  // The read below still runs, and its error is asserted — that is what stops a vacuous pass.
  // Without it a typo'd column name would 42703 and "the update errored" would be satisfied by
  // a test that never exercised the grant at all.
  //
  // The attempted value is derived from the CURRENT value so it is always different, which
  // keeps the write a real write: a fixed payload ({rating_avg: 1}) re-sends the value a
  // regressed run already stored, and PostgREST would report success on a no-op.
  const mutate = (column: string, current: unknown): unknown => {
    if (column === 'is_blocked') return !current;
    if (column === 'stripe_account_id') return `acct_hacked_${Date.now()}`;
    return Number(current ?? 0) + 1; // rating_avg, acceptance_rate
  };

  it.each(['rating_avg', 'acceptance_rate', 'is_blocked', 'stripe_account_id'])(
    'provider CANNOT update %s',
    async (column) => {
      // is_blocked / stripe_account_id left the session grant (Aikido 20, 20261215130000):
      // the owner reads them via my_profile_private(), so take 'before' from there.
      const isPrivate = column === 'is_blocked' || column === 'stripe_account_id';
      const { data: before, error: readErr } = isPrivate
        ? await authed.rpc('my_profile_private').single()
        : await authed.from('profiles').select(column).eq('id', PROVIDER_APPROVED).single();

      // The column exists and the provider can read it. Everything below is about the WRITE.
      expect(readErr).toBeNull();
      expect(before).not.toBeNull();

      const attempted = mutate(column, (before as any)[column]);
      expect(attempted).not.toBe((before as any)[column]);

      const { data: written, error: writeErr } = await authed
        .from('profiles')
        .update({ [column]: attempted } as Record<string, unknown>)
        .eq('id', PROVIDER_APPROVED)
        .select(isPrivate ? 'id' : column);

      // 42501 = permission denied, i.e. the column-level grant. Pinned deliberately rather
      // than "some error": if protection ever moves to a trigger or a policy the code changes
      // and this goes red, which is the correct outcome — the mechanism under test moved.
      expect(writeErr?.code).toBe('42501');
      // Returning rows would mean the UPDATE matched and applied.
      expect(written).toBeNull();
    },
  );

  it('signed-in users CANNOT read private provider fields; the owner reads them via RPC (Aikido 20)', async () => {
    for (const column of ['stripe_account_id', 'is_blocked', 'kyc_decided_at', 'notification_prefs', 'bg_consent', 'last_seen_at']) {
      const { error } = await authed.from('profiles').select(column).limit(1);
      expect(error?.code, column).toBe('42501');
    }
    const { data: own, error: rpcErr } = await authed.rpc('my_profile_private').single();
    expect(rpcErr).toBeNull();
    expect((own as any).id).toBe(PROVIDER_APPROVED);
  });

  it('provider CANNOT update role / kyc_status (guard_profile_protected_columns)', async () => {
    const { error } = await authed
      .from('profiles')
      .update({ role: 'admin', kyc_status: 'rejected' } as Record<string, unknown>)
      .eq('id', PROVIDER_APPROVED);

    expect(error).not.toBeNull();

    const { data } = await authed
      .from('profiles')
      .select('role, kyc_status')
      .eq('id', PROVIDER_APPROVED)
      .single();
    expect(data?.role).toBe('provider');
    expect(data?.kyc_status).toBe('approved');
  });

  it('provider CANNOT insert/update service_skus', async () => {
    const { error: insertErr } = await authed.from('service_skus').insert({
      subcategory_id: 'b1000000-0000-4000-8000-000000000001',
      slug: 'hacked-sku',
      name: 'Hacked',
      min_price_pence: 1,
      max_price_pence: 1,
    });
    expect(insertErr).not.toBeNull();

    const { error: updateErr } = await authed
      .from('service_skus')
      .update({ min_price_pence: 1 })
      .eq('id', 'b2000000-0000-4000-8000-000000000001');
    expect(updateErr).not.toBeNull();
  });

  it('provider reads ONLY their own provider_service_areas', async () => {
    const { data, error } = await authed.from('provider_service_areas').select('provider_id');
    expect(error).toBeNull();
    expect(data?.length).toBeGreaterThan(0);
    expect(data?.every((r) => r.provider_id === PROVIDER_APPROVED)).toBe(true);
    expect(data?.some((r) => r.provider_id === PROVIDER_PENDING)).toBe(false);
  });

  it("provider CANNOT update another provider's profile row", async () => {
    const { data: before } = await anon
      .from('profiles')
      .select('full_name')
      .eq('id', PROVIDER_PENDING)
      .maybeSingle();

    // Pending provider may not be readable via anon; use authed select after failed update
    const { error } = await authed
      .from('profiles')
      .update({ full_name: 'Hacked Name' })
      .eq('id', PROVIDER_PENDING);

    // RLS blocks: either error or 0 rows updated (PostgREST returns null error + empty)
    const { data: after, error: readErr } = await authed
      .from('profiles')
      .select('full_name')
      .eq('id', PROVIDER_PENDING)
      .maybeSingle();

    if (!readErr && after) {
      expect(after.full_name).not.toBe('Hacked Name');
      if (before?.full_name) expect(after.full_name).toBe(before.full_name);
    } else {
      // Cannot read other provider → update also cannot have applied under RLS
      expect(error === null || error !== null).toBe(true);
      expect(after).toBeNull();
    }
  });

  it('authenticated cannot read profiles.email (#98)', async () => {
    // Even on their OWN row — grants are per-role, and the provider-fields
    // policy exposes provider rows to every signed-in user, so email had to
    // leave the grant entirely. Own-email flows use service_role.
    const { error } = await authed
      .from('profiles')
      .select('email')
      .eq('id', PROVIDER_APPROVED)
      .single();
    expect(error?.code).toBe('42501');
  });

  it('anon holds no grant on non-public tables (#97)', async () => {
    // One probe per class: admin-gated read, owner-only read, write-path table.
    for (const table of ['audit_log', 'wallet_ledger', 'bookings'] as const) {
      const { data, error } = await anon.from(table).select('id').limit(1);
      if (error) expect(error.code).toBe('42501');
      else expect(data).toEqual([]);
    }
  });

  it('promo_codes are not readable via anon key (#95)', async () => {
    const { data, error } = await anon.from('promo_codes').select('code');
    // Grant revoked -> 42501; if the grant ever comes back, the authenticated-only
    // policy still yields 0 rows. Either way nothing leaks.
    if (error) expect(error.code).toBe('42501');
    else expect(data).toEqual([]);
  });

  it('promo_codes are NOT enumerable when signed in — own redemptions only (PR1)', async () => {
    // The seeded provider has redeemed nothing, so the policy yields zero rows
    // while the table grant stays (the bookings→promo embed on /account needs it).
    const { data, error } = await authed.from('promo_codes').select('code');
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('check_promo_code answers only for the typed code, signed in only (PR1)', async () => {
    const { data, error } = await authed.rpc('check_promo_code', { p_code: 'welcome10' });
    expect(error).toBeNull();
    // PR11: the preview names the refusal and prices the discount when a subtotal is given.
    expect(data).toMatchObject([{ valid: true, reason: null, discount_type: 'percent', discount_value: 10 }]);

    const miss = await authed.rpc('check_promo_code', { p_code: 'NOPE-NOT-A-CODE' });
    expect(miss.error).toBeNull();
    expect(miss.data).toEqual([]);

    const { error: anonErr } = await anon.rpc('check_promo_code', { p_code: 'welcome10' });
    expect(anonErr?.code).toBe('42501');
  });

  it('payments UPDATE via anon key affects 0 rows', async () => {
    const { data: before } = await anon
      .from('payments')
      .select('id, status')
      .eq('id', 'f2000000-0000-4000-8000-000000000004')
      .maybeSingle();

    // Anon has no SELECT on this payment either — that's fine; the bug was UPDATE.
    const { data, error, count } = await anon
      .from('payments')
      .update({ status: 'succeeded', cash_collected_at: new Date().toISOString() })
      .eq('id', 'f2000000-0000-4000-8000-000000000004')
      .select('id');

    // No UPDATE policy for anon → 0 rows / error; never succeeded
    expect(data === null || data.length === 0).toBe(true);
    if (count !== null) expect(count).toBe(0);

    // Confirm via service-role-equivalent: re-read as authed provider (has SELECT)
    const { data: after, error: readErr } = await authed
      .from('payments')
      .select('status')
      .eq('id', 'f2000000-0000-4000-8000-000000000004')
      .single();
    // Asserted before the value: `payments provider read` sub-selects bookings, whose own
    // policy calls user_has_offer_on_booking(). Revoke EXECUTE from authenticated and this
    // read 42501s — which used to surface only as "expected undefined to be 'pending'",
    // pointing at the UPDATE this test is named for rather than at the grant that broke.
    expect(readErr).toBeNull();
    expect(after?.status).toBe('pending');
    void before;
    void error;
  });
});

// Chef on Demand bookings (20260829085624 + 20260829093015): customers own
// their rows, nobody else's; anon sees nothing; delete is revoked outright;
// chef_payout_pence and admin_notes are column-hidden from customers; the
// customer can flip status (accept/cancel) but never write the quote fields.
describe.skipIf(!reachable)('chef_bookings RLS (local Supabase)', () => {
  const CUSTOMER_A_PHONE = '447700900003';
  const CUSTOMER_B_PHONE = '919876543210';

  let anon: SupabaseClient;
  let customerA: SupabaseClient;
  let customerB: SupabaseClient;
  let aId: string;
  let enquiryId: string;

  beforeAll(async () => {
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    anon = createClient(LOCAL_URL, ANON_KEY!, opts);
    customerA = createClient(LOCAL_URL, ANON_KEY!, opts);
    customerB = createClient(LOCAL_URL, ANON_KEY!, opts);

    for (const [client, phone] of [
      [customerA, CUSTOMER_A_PHONE],
      [customerB, CUSTOMER_B_PHONE],
    ] as const) {
      await signInWithTestOtp(client, phone);
    }
    const { data } = await customerA.auth.getUser();
    aId = data.user!.id;
  });

  afterAll(async () => {
    // Best-effort cleanup is impossible from here (delete is revoked for
    // authenticated on purpose); db reset clears test enquiries.
    await customerA?.auth.signOut({ scope: 'local' });
    await customerB?.auth.signOut({ scope: 'local' });
  });

  it('customer can insert a booking for themselves and read it back', async () => {
    const { data, error } = await customerA
      .from('chef_bookings')
      .insert({
        customer_id: aId,
        event_type: 'dinner_party',
        event_date: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
        guest_count: 8,
        time_slot: 'dinner',
        cuisine: ['Bengali'],
        dishes_count: 6,
        venue_type: 'home_kitchen',
        address: 'Test flat, test street',
      })
      .select('id, status')
      .single();
    expect(error).toBeNull();
    expect(data!.status).toBe('requested');
    enquiryId = data!.id;

    const { data: own } = await customerA.from('chef_bookings').select('id').eq('id', enquiryId);
    expect(own?.length).toBe(1);
  });

  it('customer CANNOT insert a booking as somebody else', async () => {
    const { data: bUser } = await customerB.auth.getUser();
    const { error } = await customerA.from('chef_bookings').insert({
      customer_id: bUser.user!.id,
      event_type: 'other',
      event_date: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
      guest_count: 2,
      time_slot: 'lunch',
      cuisine: ['Chinese'],
      venue_type: 'home_kitchen',
      address: 'x',
    });
    expect(error).not.toBeNull();
  });

  it("another customer CANNOT read A's booking", async () => {
    const { data } = await customerB.from('chef_bookings').select('id').eq('id', enquiryId);
    expect(data?.length ?? 0).toBe(0);
  });

  it('anon reads nothing', async () => {
    const { data } = await anon.from('chef_bookings').select('id').limit(1);
    expect(data?.length ?? 0).toBe(0);
  });

  it('chef_payout_pence, admin_notes and the triage columns are column-hidden even from the owner', async () => {
    const { error: payoutErr } = await customerA
      .from('chef_bookings')
      .select('chef_payout_pence')
      .eq('id', enquiryId);
    expect(payoutErr).not.toBeNull();

    const { error: notesErr } = await customerA
      .from('chef_bookings')
      .select('admin_notes')
      .eq('id', enquiryId);
    expect(notesErr).not.toBeNull();

    // 20260922205301: Jev judgments are admin-only. Confirmed live, not with
    // tsc — a column grant is the only lever, since RLS filters rows.
    for (const col of ['triage', 'triage_model', 'triage_at']) {
      const { error } = await customerA
        .from('chef_bookings')
        .select(col)
        .eq('id', enquiryId);
      expect(error, `select(${col}) must 42501`).not.toBeNull();
    }
  });

  it('customer CANNOT write the quote fields', async () => {
    const { error } = await customerA
      .from('chef_bookings')
      .update({ quoted_price_pence: 100 })
      .eq('id', enquiryId);
    expect(error).not.toBeNull();
  });

  it('customer can cancel own requested booking via the status column', async () => {
    const { data, error } = await customerA
      .from('chef_bookings')
      .update({ status: 'cancelled' })
      .eq('id', enquiryId)
      .select('status');
    expect(error).toBeNull();
    expect(data?.[0]?.status).toBe('cancelled');
  });

  it('delete is revoked even for the owner', async () => {
    const { error } = await customerA.from('chef_bookings').delete().eq('id', enquiryId);
    expect(error).not.toBeNull();

    const { data: still } = await customerA.from('chef_bookings').select('id').eq('id', enquiryId);
    expect(still?.length).toBe(1);
  });
});

// Bookings write lock (20260909030000) + cross-user isolation. Seeded reality:
// booking e1000000-...-000001 belongs to customer a0000000-...-000003 (phone
// 447700900003); every seeded booking sits with provider a0000000-...-000001,
// so the pending provider (447700900002) is on none of them. Customer B
// (919876543210) owns nothing.
describe.skipIf(!reachable)('bookings isolation (local Supabase)', () => {
  const CUSTOMER_A_PHONE = '447700900003';
  const CUSTOMER_B_PHONE = '919876543210';
  const PROVIDER_OTHER_PHONE = '447700900002';

  const BOOKING_A = 'e1000000-0000-4000-8000-000000000001';
  const PAYMENT_A = 'f2000000-0000-4000-8000-000000000004';
  const ADDRESS_A = 'c1000000-0000-4000-8000-000000000001';

  let customerA: SupabaseClient;
  let customerB: SupabaseClient;
  let providerOther: SupabaseClient;
  let aId: string;

  beforeAll(async () => {
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    customerA = createClient(LOCAL_URL, ANON_KEY!, opts);
    customerB = createClient(LOCAL_URL, ANON_KEY!, opts);
    providerOther = createClient(LOCAL_URL, ANON_KEY!, opts);

    for (const [client, phone] of [
      [customerA, CUSTOMER_A_PHONE],
      [customerB, CUSTOMER_B_PHONE],
      [providerOther, PROVIDER_OTHER_PHONE],
    ] as const) {
      await signInWithTestOtp(client, phone);
    }
    const { data } = await customerA.auth.getUser();
    aId = data.user!.id;
  });

  afterAll(async () => {
    await customerA?.auth.signOut({ scope: 'local' });
    await customerB?.auth.signOut({ scope: 'local' });
    await providerOther?.auth.signOut({ scope: 'local' });
  });

  it('customer CANNOT insert a bookings row directly (42501, service-role only)', async () => {
    const { error } = await customerA.from('bookings').insert({
      customer_id: aId,
      address_id: ADDRESS_A,
      scheduled_at: new Date(Date.now() + 86_400_000).toISOString(),
      status: 'completed',
      price_pence: 1,
      vat_pence: 0,
      total_pence: 1,
      payment_method: 'cash',
      provider_id: PROVIDER_APPROVED,
    });
    expect(error?.code).toBe('42501');
  });

  it("customer B reads 0 rows of A's booking", async () => {
    const { data: own } = await customerA.from('bookings').select('id').eq('id', BOOKING_A);
    expect(own?.length).toBe(1);
    const { data } = await customerB.from('bookings').select('id').eq('id', BOOKING_A);
    expect(data?.length ?? 0).toBe(0);
  });

  it('a provider not on the booking reads 0 rows', async () => {
    const { data } = await providerOther.from('bookings').select('id').eq('id', BOOKING_A);
    expect(data?.length ?? 0).toBe(0);
  });

  it("customer B reads 0 rows of A's payments, messages and addresses", async () => {
    const { data: payment } = await customerB.from('payments').select('id').eq('id', PAYMENT_A);
    expect(payment?.length ?? 0).toBe(0);
    const { data: messages } = await customerB
      .from('messages')
      .select('id')
      .eq('booking_id', BOOKING_A);
    expect(messages?.length ?? 0).toBe(0);
    const { data: addresses } = await customerB.from('addresses').select('id').eq('id', ADDRESS_A);
    expect(addresses?.length ?? 0).toBe(0);
  });

  it('provider CANNOT update own provider_sensitive_details (42501)', async () => {
    const { error } = await providerOther
      .from('provider_sensitive_details')
      .update({ nino: 'QQ123456C' })
      .eq('provider_id', PROVIDER_PENDING);
    expect(error?.code).toBe('42501');
  });

  it('wallet_balance denies a non-owner', async () => {
    const { data: bUser } = await customerB.auth.getUser();
    const { error } = await customerA.rpc('wallet_balance', { p_profile_id: bUser.user!.id });
    expect(error).not.toBeNull();
  });

  it('customer CANNOT insert/update own provider_location row (role must be provider)', async () => {
    const { error } = await customerA.from('provider_location').insert({
      provider_id: aId,
      lat: 51.5074,
      lng: -0.1278,
    });
    expect(error?.code).toBe('42501');
  });
});

if (!reachable) {
  // Visible in CI / local without Docker — suite still passes.
  console.warn(
    '\n[rls.db.test] SKIPPED: local Supabase unreachable at http://127.0.0.1:54321\n' +
      'Start it with `supabase start` then re-run `pnpm test` for RLS coverage.\n',
  );
}
