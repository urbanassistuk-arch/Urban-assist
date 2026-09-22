import { expect, test } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { serviceClient } from '../support/fixtures';
import { SEED, TEST_OTP, supabaseConfig } from '../support/env';

// chef_bookings is in the supabase_realtime publication (20260829093015 §6).
// That is a SECOND read path: PostgREST column grants govern /rest/v1, the
// websocket payload is its own surface, and column grants do not apply to it.
//
// Nothing asserted this before. apps/customer/__tests__/chef-e2e.ts T4 ("Customer
// sees quote in realtime") mocks the browser client's channel, so it never saw a
// payload; and that file is @vitest-environment jsdom, where undici's WebSocket
// cannot even subscribe (jsdom's EventTarget rejects undici's Event instances).
// A Playwright spec runs in Node against the local stack — a real socket, and the
// same publication a production customer's browser subscribes to.
//
// Property under test: nothing admin-only reaches the owner's channel. That means
// chef_payout_pence and admin_notes (the exposure that predates triage) and the
// triage columns added by 20260923090000.

const SECRET_KEYS = ['chef_payout_pence', 'admin_notes', 'triage', 'triage_model', 'triage_at'];

test.describe('chef_bookings realtime payload isolation', () => {
  let admin: SupabaseClient;
  let customer: SupabaseClient;
  let bookingId: string;

  test.beforeAll(async () => {
    const { url, anonKey, serviceKey } = supabaseConfig();
    if (!anonKey || !serviceKey) test.skip(true, 'local Supabase env not captured');

    admin = serviceClient();

    // Sign in the seeded customer so the channel sees the row RLS allows.
    customer = createClient(url, anonKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await customer.auth.signInWithOtp({ phone: SEED.customer.phoneE164 });
    const { error: otpErr } = await customer.auth.verifyOtp({
      phone: SEED.customer.phoneE164,
      token: TEST_OTP,
      type: 'sms',
    });
    if (otpErr) test.skip(true, `customer OTP failed: ${otpErr.message}`);

    const { data, error } = await customer
      .from('chef_bookings')
      .insert({
        customer_id: SEED.customer.id,
        event_type: 'dinner_party',
        event_date: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
        guest_count: 40,
        time_slot: 'dinner',
        cuisine: ['Live Grill'],
        dishes_count: 8,
        venue_type: 'outdoor',
        helpers_count: 1,
        address: 'Realtime payload test address',
        notes: 'budget is flexible',
      })
      .select('id')
      .single();
    if (error) test.skip(true, `could not create chef_booking: ${error.message}`);
    bookingId = data!.id;
  });

  test.afterAll(async () => {
    if (bookingId) await admin?.from('chef_bookings').delete().eq('id', bookingId).then(() => {});
    await customer?.auth.signOut().catch(() => {});
    await admin?.auth.signOut().catch(() => {});
  });

  test('never pushes payout, admin_notes or the triage columns to the owner', async () => {
    test.skip(!bookingId, 'no chef_booking to subscribe to');

    let received: Record<string, unknown> | null = null;
    const channel = customer
      .channel(`chef-rt-${bookingId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'chef_bookings', filter: `id=eq.${bookingId}` },
        (payload: { new?: Record<string, unknown> }) => {
          received = payload.new ?? {};
        },
      );

    const subscribed = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 15_000);
      channel.subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timer);
          resolve(true);
        }
      });
    });
    expect(subscribed, 'realtime channel never SUBSCRIBED').toBe(true);

    // Service role writes the admin-only fields so the WAL row actually carries
    // them. The triage columns land with 20260923090000; against a database that
    // has not been migrated the write is refused, so fall back to the two columns
    // that have always been there — "nothing admin-only reaches the customer" is
    // testable either way.
    const withTriage = {
      admin_notes: 'realtime secret ops note',
      chef_payout_pence: 320000,
      triage: { answers: { allergy: { type: 'noul', noul: 0.91 } } },
      triage_model: 'jev-1.13.0',
      triage_at: new Date().toISOString(),
    };
    let { error: updErr } = await admin
      .from('chef_bookings')
      .update(withTriage)
      .eq('id', bookingId);
    const missingColumn =
      updErr?.code === '42703' || /schema cache|could not find/i.test(updErr?.message ?? '');
    if (missingColumn) {
      ({ error: updErr } = await admin
        .from('chef_bookings')
        .update({
          admin_notes: withTriage.admin_notes,
          chef_payout_pence: withTriage.chef_payout_pence,
        })
        .eq('id', bookingId));
    }
    expect(updErr, 'service-role write of admin-only fields failed').toBeNull();

    const deadline = Date.now() + 15_000;
    while (!received && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 100));
    }
    await customer.removeChannel(channel);

    expect(received, 'no UPDATE event reached the customer channel').not.toBeNull();
    const keys = Object.keys(received!);
    for (const secret of SECRET_KEYS) {
      expect(keys, `realtime payload leaked ${secret}`).not.toContain(secret);
    }
    // The row is still described — the payload is filtered, not emptied.
    expect(keys).toContain('id');
  });
});
