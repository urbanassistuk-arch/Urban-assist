import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteUserAccount } from '../../domain/src/account/services/account-service';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';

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

describe.skipIf(!reachable)('account deletion anonymise-then-delete (Phase 2.2)', () => {
  let service: SupabaseClient;
  let anon: SupabaseClient;
  const createdBookingIds: string[] = [];
  const createdAddressIds: string[] = [];
  const createdUserIds: string[] = [];
  let categoryId: string;
  let providerId: string;

  beforeAll(async () => {
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    service = createClient(LOCAL_URL, SERVICE_KEY!, opts);
    anon = createClient(LOCAL_URL, ANON_KEY!, opts);

    const { data: cat } = await service.from('service_categories').select('id').limit(1).single();
    const { data: pro } = await service
      .from('profiles')
      .select('id')
      .eq('role', 'provider')
      .limit(1)
      .single();
    categoryId = cat!.id;
    providerId = pro!.id;
  });

  afterAll(async () => {
    for (const id of createdBookingIds) {
      await service?.from('wallet_ledger').delete().eq('booking_id', id);
      await service?.from('reviews').delete().eq('booking_id', id);
      await service?.from('bookings').delete().eq('id', id);
    }
    for (const id of createdAddressIds) {
      await service?.from('addresses').delete().eq('id', id);
    }
    for (const id of createdUserIds) {
      await service?.auth.admin.deleteUser(id).catch(() => undefined);
    }
  });

  it('rejects non-service-role RPC invocation and preserves completed history on account deletion', async () => {
    const anonRes = await (anon as any).rpc('anonymise_user_account', {
      p_user_id: 'a0000000-0000-4000-8000-000000000008',
    });
    expect(anonRes.error?.code).toBe('42501');

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1e5)}`;
    const { data: createdAuth, error: userErr } = await service.auth.admin.createUser({
      email: `delete-test-${suffix}@example.com`,
      email_confirm: true,
      user_metadata: { role: 'customer', full_name: 'Delete Me' },
    });
    expect(userErr).toBeNull();
    const customerId = createdAuth.user!.id;
    createdUserIds.push(customerId);

    const { data: addr, error: addrErr } = await service
      .from('addresses')
      .insert({
        profile_id: customerId,
        label: 'Home',
        line1: '10 Downing Street',
        city: 'London',
        postcode: 'SW1A 2AA',
      })
      .select('id')
      .single();
    expect(addrErr).toBeNull();
    createdAddressIds.push(addr!.id);

    const start = new Date(Date.now() - 86_400_000).toISOString();
    const end = new Date(Date.now() - 82_800_000).toISOString();
    const { data: booking, error: bookingErr } = await service
      .from('bookings')
      .insert({
        short_code: `UA${Math.floor(100000 + Math.random() * 899999)}`,
        customer_id: customerId,
        provider_id: providerId,
        category_id: categoryId,
        address_id: addr!.id,
        scheduled_at: start,
        ends_at: end,
        duration_mins: 60,
        status: 'completed',
        price_pence: 4500,
        vat_pence: 900,
        total_pence: 5400,
        payment_method: 'card',
        notes: 'Key safe code 4321',
        completed_at: end,
      })
      .select('id')
      .single();
    expect(bookingErr).toBeNull();
    createdBookingIds.push(booking!.id);

    const { error: revErr } = await service.from('reviews').insert({
      booking_id: booking!.id,
      author_id: customerId,
      target_id: providerId,
      direction: 'customer_to_provider',
      rating: 5,
      comment: 'Punctual and thorough',
    });
    expect(revErr).toBeNull();

    // Net zero wallet ledger (500 credit then -500 debit) so balance does not block deletion,
    // while verifying historical ledger rows survive deletion without profile_id attached.
    const { error: wlErr } = await service.from('wallet_ledger').insert([
      { profile_id: customerId, booking_id: booking!.id, amount_pence: 500, reason: 'promo_credit' },
      { profile_id: customerId, booking_id: booking!.id, amount_pence: -500, reason: 'booking_spend' },
    ]);
    expect(wlErr).toBeNull();

    const outcome = await deleteUserAccount(service, service, customerId);
    expect(outcome).toEqual({ ok: true });

    const { data: survivedBooking } = await service
      .from('bookings')
      .select('id, customer_id, address_id, notes, total_pence, status')
      .eq('id', booking!.id)
      .single();
    expect(survivedBooking).toMatchObject({
      id: booking!.id,
      customer_id: null,
      address_id: null,
      notes: null,
      total_pence: 5400,
      status: 'completed',
    });

    const { data: survivedReview } = await service
      .from('reviews')
      .select('booking_id, author_id, target_id, rating, comment')
      .eq('booking_id', booking!.id)
      .single();
    expect(survivedReview).toMatchObject({
      booking_id: booking!.id,
      author_id: null,
      target_id: providerId,
      rating: 5,
    });

    const { data: survivedLedger } = await service
      .from('wallet_ledger')
      .select('profile_id, amount_pence')
      .eq('booking_id', booking!.id);
    expect(survivedLedger).toHaveLength(2);
    expect(survivedLedger!.every((r) => r.profile_id === null)).toBe(true);

    const { data: profileRow } = await service
      .from('profiles')
      .select('id')
      .eq('id', customerId)
      .maybeSingle();
    expect(profileRow).toBeNull();
  });

  it('refuses deletion while a booking is still matching, and leaves the account intact', async () => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1e5)}`;
    const { data: createdAuth, error: userErr } = await service.auth.admin.createUser({
      email: `delete-pending-${suffix}@example.com`,
      email_confirm: true,
      user_metadata: { role: 'customer', full_name: 'Still Booking' },
    });
    expect(userErr).toBeNull();
    const customerId = createdAuth.user!.id;
    createdUserIds.push(customerId);

    const { data: addr, error: addrErr } = await service
      .from('addresses')
      .insert({ profile_id: customerId, label: 'Home', line1: '1 Test Road', city: 'London', postcode: 'EC1V 2NX' })
      .select('id')
      .single();
    expect(addrErr).toBeNull();
    createdAddressIds.push(addr!.id);

    const start = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const end = new Date(Date.now() + 2 * 86_400_000 + 3_600_000).toISOString();
    const { data: booking, error: bookingErr } = await service
      .from('bookings')
      .insert({
        short_code: `UA${Math.floor(100000 + Math.random() * 899999)}`,
        customer_id: customerId,
        category_id: categoryId,
        address_id: addr!.id,
        scheduled_at: start,
        ends_at: end,
        duration_mins: 60,
        status: 'pending_match',
        price_pence: 4500,
        vat_pence: 900,
        total_pence: 5400,
        payment_method: 'cash',
      })
      .select('id')
      .single();
    expect(bookingErr).toBeNull();
    createdBookingIds.push(booking!.id);

    const outcome = await deleteUserAccount(service, service, customerId);
    expect(outcome.ok).toBe(false);

    const { data: stillThere } = await service
      .from('bookings')
      .select('customer_id, address_id')
      .eq('id', booking!.id)
      .single();
    expect(stillThere).toMatchObject({ customer_id: customerId, address_id: addr!.id });

    const { data: profileRow } = await service.from('profiles').select('id').eq('id', customerId).maybeSingle();
    expect(profileRow).not.toBeNull();
  });
});

if (!reachable) {
  console.warn(
    '\n[account-deletion.db.test] SKIPPED: local Supabase unreachable at http://127.0.0.1:54321\n' +
      'Start it with `supabase start` then re-run `pnpm test` for account deletion DB coverage.\n',
  );
}
