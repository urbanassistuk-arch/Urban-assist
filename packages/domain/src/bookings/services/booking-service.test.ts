import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('@urban-assist/domain/matching', () => ({ sendNextOffer: vi.fn() }));
vi.mock('@urban-assist/domain/analytics', () => ({ track: vi.fn() }));
vi.mock('@urban-assist/integrations/firebase', () => ({
  appendBookingStatus: vi.fn(),
}));
const stripeMock = vi.hoisted(() => ({ retrieve: vi.fn(), cancel: vi.fn() }));
vi.mock('@urban-assist/integrations/stripe', () => ({
  createBookingIntent: vi.fn(),
  refundPaymentIntent: vi.fn(),
  stripeConfigured: vi.fn(() => false),
  stripe: () => ({ paymentIntents: { retrieve: stripeMock.retrieve, cancel: stripeMock.cancel } }),
}));

import { cancelBooking, computeNetServicePrice, confirmCashPayment, createBooking, retryMatching, settleCancelledBookingMoney } from './booking-service';
import { sendNextOffer } from '@urban-assist/domain/matching';
import { appendBookingStatus } from '@urban-assist/integrations/firebase';
import { createBookingIntent, refundPaymentIntent, stripeConfigured } from '@urban-assist/integrations/stripe';

const CUSTOMER_ID = 'cust-1';
const BOOKING_ID = 'b-1';

describe('computeNetServicePrice add-ons', () => {
  const SKU = { id: 'sku-1', name: 'Deep clean', min_price_pence: 5000, duration_mins: 120, subcategory: { category_id: 'cat-clean' } };
  const OVEN = { id: 'sku-2', name: 'Oven clean', min_price_pence: 3000, duration_mins: 60, subcategory: { category_id: 'cat-clean' } };
  const LAWN = { id: 'sku-3', name: 'Lawn mow', min_price_pence: 2000, duration_mins: 45, subcategory: { category_id: 'cat-garden' } };

  // One chainable mock per table: single/maybeSingle/list results are slotted by
  // terminal call, matching the three service_skus reads the function makes.
  function table(slots: { single?: unknown; maybeSingle?: unknown; list?: unknown }) {
    const c: any = {
      then: (res: (v: unknown) => unknown) => Promise.resolve(slots.list ?? { data: [], error: null }).then(res),
    };
    for (const m of ['select', 'eq', 'in']) c[m] = vi.fn(() => c);
    c.single = vi.fn(() => Promise.resolve(slots.single ?? { data: null, error: null }));
    c.maybeSingle = vi.fn(() => Promise.resolve(slots.maybeSingle ?? { data: null, error: null }));
    return c;
  }

  function admin(addonRows: unknown[], l4: { variants?: unknown[]; addOns?: unknown[] } = {}) {
    const tables: Record<string, any> = {
      service_sku_variants: table({ list: { data: l4.variants ?? [], error: null } }),
      service_sku_addons: table({ list: { data: l4.addOns ?? [], error: null } }),
      service_skus: table({
        single: { data: SKU, error: null },
        maybeSingle: { data: { min_price_pence: SKU.min_price_pence }, error: null },
        list: { data: addonRows, error: null },
      }),
      addresses: table({ maybeSingle: { data: { postcode: 'SW1A 1AA' }, error: null } }),
      pricing_modifiers: table({ list: { data: [], error: null } }),
    };
    return { from: vi.fn((t: string) => tables[t]) } as unknown as SupabaseClient;
  }

  const input = { serviceSkuId: SKU.id, addressId: 'addr-1', scheduledAt: '2026-09-10T10:00:00Z', ownerId: CUSTOMER_ID };

  it('sums same-category add-ons into the base price and lists every item', async () => {
    const r = await computeNetServicePrice(admin([OVEN]), { ...input, addonSkuIds: [OVEN.id] });
    expect(r.basePence).toBe(8000);
    expect(r.items.map((i) => i.service_sku_id)).toEqual([SKU.id, OVEN.id]);
    expect(r.items[1]).toMatchObject({ name: 'Oven clean', price_pence: 3000, duration_mins: 60 });
  });

  it('rejects an add-on from another category', async () => {
    await expect(
      computeNetServicePrice(admin([LAWN]), { ...input, addonSkuIds: [LAWN.id] }),
    ).rejects.toThrow('addon_category_mismatch');
  });

  it('rejects an unknown or inactive add-on and ignores a duplicate of the primary', async () => {
    await expect(
      computeNetServicePrice(admin([]), { ...input, addonSkuIds: ['sku-missing'] }),
    ).rejects.toThrow('addon_not_found');
    const r = await computeNetServicePrice(admin([]), { ...input, addonSkuIds: [SKU.id] });
    expect(r.basePence).toBe(5000);
    expect(r.items).toHaveLength(1);
  });

  it('re-prices a line from its variant and add-on rows, never the client', async () => {
    const row = { slug: 's', sort_order: 0, is_active: true, sku_id: SKU.id };
    const r = await computeNetServicePrice(
      admin([], {
        variants: [{ ...row, id: 'v-1', name: 'Large home', price_pence: 7000, duration_mins: 180 }],
        addOns: [{ ...row, id: 'a-1', name: 'Fridge', price_pence: 1500, duration_mins: 30, max_quantity: 2 }],
      }),
      { ...input, selections: { [SKU.id]: { variantId: 'v-1', addOns: [{ addOnId: 'a-1', quantity: 2 }] } } },
    );
    expect(r.basePence).toBe(10_000);
    expect(r.items[0]).toMatchObject({
      name: 'Deep clean (Large home)',
      price_pence: 10_000,
      duration_mins: 240,
      variant_id: 'v-1',
      addons: [{ addon_id: 'a-1', quantity: 2, price_pence: 1500 }],
    });
    await expect(
      computeNetServicePrice(admin([]), { ...input, selections: { 'sku-not-booked': { variantId: 'v-1' } } }),
    ).rejects.toThrow('variant_not_found');
  });

  it('gives every line both L4 keys so a mixed bulk insert never sends NULL addons', async () => {
    const row = { slug: 's', sort_order: 0, is_active: true, sku_id: SKU.id };
    const r = await computeNetServicePrice(
      admin([OVEN], { variants: [{ ...row, id: 'v-1', name: 'Large home', price_pence: 7000, duration_mins: 180 }] }),
      { ...input, addonSkuIds: [OVEN.id], selections: { [SKU.id]: { variantId: 'v-1' } } },
    );
    expect(r.items[1]).toMatchObject({ service_sku_id: OVEN.id, variant_id: null, addons: [] });
    for (const i of r.items) expect(Object.keys(i)).toEqual(expect.arrayContaining(['variant_id', 'addons']));
  });
});

function makeOffersClient() {
  const client: any = {};
  client.delete = vi.fn(() => client);
  client.eq = vi.fn(() => Promise.resolve({ error: null }));
  return client;
}

function makeBookingsClient(bookingResult: unknown, updateResult: unknown) {
  const client: any = {};
  client.select = vi.fn(() => client);
  client.update = vi.fn(() => client);
  client.eq = vi.fn(() => client);
  client.in = vi.fn(() => client);
  client.single = vi.fn(() => Promise.resolve(bookingResult));
  client.maybeSingle = vi.fn(() => Promise.resolve(updateResult));
  return client;
}

function makeAdmin(booking: unknown, status: string, updateResult?: unknown) {
  const bookings = makeBookingsClient(
    booking ?? { data: { id: BOOKING_ID, customer_id: CUSTOMER_ID, status }, error: null },
    updateResult ?? { data: { id: BOOKING_ID }, error: null },
  );
  const offers = makeOffersClient();
  const admin = {
    from: vi.fn((table: string) => (table === 'bookings' ? bookings : offers)),
  };
  return { admin: admin as unknown as SupabaseClient, bookings, offers };
}

describe('retryMatching state allowlist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requeues an unmatched booking through the guarded update', async () => {
    const { admin, bookings, offers } = makeAdmin(null, 'unmatched');
    await retryMatching({} as SupabaseClient, admin, {
      bookingId: BOOKING_ID,
      userId: CUSTOMER_ID,
    });

    expect(bookings.select).toHaveBeenCalledWith('id, customer_id, status');
    expect(offers.delete).toHaveBeenCalled();
    expect(bookings.update).toHaveBeenCalledWith({
      status: 'pending_match',
      provider_id: null,
      matched_at: null,
    });
    expect(bookings.in).toHaveBeenCalledWith('status', ['unmatched']);
    expect(bookings.maybeSingle).toHaveBeenCalled();
    expect(appendBookingStatus).toHaveBeenCalledTimes(1);
    expect(sendNextOffer).toHaveBeenCalledWith(admin, BOOKING_ID);
  });

  it.each(['completed', 'in_progress', 'assigned', 'cancelled', 'pending_match', 'disputed'])(
    'refuses to requeue a %s booking',
    async (status) => {
      const { admin, bookings } = makeAdmin(null, status);
      await expect(
        retryMatching({} as SupabaseClient, admin, {
          bookingId: BOOKING_ID,
          userId: CUSTOMER_ID,
        }),
      ).rejects.toThrow('not_retryable');

      expect(bookings.update).not.toHaveBeenCalled();
      expect(sendNextOffer).not.toHaveBeenCalled();
      expect(appendBookingStatus).not.toHaveBeenCalled();
    },
  );

  it('rejects a caller who does not own the booking', async () => {
    const { admin } = makeAdmin(null, 'unmatched');
    await expect(
      retryMatching({} as SupabaseClient, admin, { bookingId: BOOKING_ID, userId: 'stranger' }),
    ).rejects.toThrow('forbidden');
  });

  it('reports a missing booking', async () => {
    const { admin } = makeAdmin({ data: null, error: { message: 'no rows' } }, 'unmatched');
    await expect(
      retryMatching({} as SupabaseClient, admin, { bookingId: BOOKING_ID, userId: CUSTOMER_ID }),
    ).rejects.toThrow('booking_not_found');
  });

  it('surfaces a concurrent state change between read and write', async () => {
    const { admin, offers } = makeAdmin(null, 'unmatched', { data: null, error: null });
    await expect(
      retryMatching({} as SupabaseClient, admin, { bookingId: BOOKING_ID, userId: CUSTOMER_ID }),
    ).rejects.toThrow('booking_update_conflict');
    expect(offers.delete).not.toHaveBeenCalled();
    expect(sendNextOffer).not.toHaveBeenCalled();
  });

  it('stops before dispatch when offer cleanup fails', async () => {
    const { admin, offers } = makeAdmin(null, 'unmatched');
    offers.eq.mockResolvedValueOnce({ error: { message: 'cleanup_failed' } });

    await expect(
      retryMatching({} as SupabaseClient, admin, { bookingId: BOOKING_ID, userId: CUSTOMER_ID }),
    ).rejects.toThrow('cleanup_failed');
    expect(sendNextOffer).not.toHaveBeenCalled();
    expect(appendBookingStatus).not.toHaveBeenCalled();
  });
});

/**
 * Cancel money settlement (audit #5/#6): one idempotent function returns the
 * customer's money on every cancel path. Stripe is the truth for the card.
 */
describe('cancel money settlement', () => {
  const PI_AMOUNT = 4000;
  const WALLET = 1000;

  function chain(awaited: unknown) {
    const c: any = { then: (res: any, rej: any) => Promise.resolve(awaited).then(res, rej) };
    for (const m of ['select', 'update', 'insert', 'delete', 'eq', 'in', 'lt']) c[m] = vi.fn(() => c);
    c.single = vi.fn(() => Promise.resolve({ data: null, error: null }));
    c.maybeSingle = vi.fn(() => Promise.resolve({ data: null, error: null }));
    return c;
  }

  function harness(opts: { statuses: string[]; payment?: Record<string, unknown> | null; walletError?: unknown }) {
    const bookings = chain({ error: null });
    for (const status of opts.statuses) {
      bookings.single.mockResolvedValueOnce({
        data: {
          id: BOOKING_ID, customer_id: CUSTOMER_ID, provider_id: null, status,
          scheduled_at: new Date(Date.now() + 2 * 3600_000).toISOString(),
          wallet_applied_pence: WALLET,
        },
        error: null,
      });
    }
    bookings.maybeSingle.mockResolvedValue({ data: { id: BOOKING_ID }, error: null });
    const payment = opts.payment ?? { id: 'pay-1', method: 'card', status: 'succeeded', stripe_payment_intent_id: 'pi_1' };
    const payments = chain({ data: opts.payment === null ? [] : [payment], error: null });
    const wallet = chain({ error: opts.walletError ?? null });
    const tables: Record<string, any> = { bookings, payments, wallet_ledger: wallet };
    const admin = { from: vi.fn((t: string) => tables[t] ?? chain({ error: null })) } as unknown as SupabaseClient;
    return { admin, bookings, wallet };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    stripeMock.retrieve.mockResolvedValue({ id: 'pi_1', status: 'succeeded', amount: PI_AMOUNT, latest_charge: { amount_refunded: 0 } });
  });

  it('customer cancel: wallet back once, card refunded IN FULL (no fee) with a stable key', async () => {
    const { admin, wallet } = harness({ statuses: ['assigned', 'cancelled'] });
    await cancelBooking(admin, { bookingId: BOOKING_ID, userId: CUSTOMER_ID });

    expect(wallet.insert).toHaveBeenCalledWith({
      profile_id: CUSTOMER_ID, amount_pence: WALLET, reason: 'booking_cancel_refund', booking_id: BOOKING_ID,
    });
    // Full charge, keyed by what was already refunded: a retry reuses the key.
    expect(refundPaymentIntent).toHaveBeenCalledWith('pi_1', PI_AMOUNT, `urban-assist:booking:${BOOKING_ID}:cancel-refund:pi_1:0`);
    expect(stripeMock.cancel).not.toHaveBeenCalled();
  });

  it('a retry on an already-cancelled booking settles instead of failing not_cancellable', async () => {
    const { admin } = harness({ statuses: ['cancelled', 'cancelled'] });
    await expect(cancelBooking(admin, { bookingId: BOOKING_ID, userId: CUSTOMER_ID })).resolves.toBeUndefined();
    expect(refundPaymentIntent).toHaveBeenCalledTimes(1);
  });

  it('an unpaid intent is CANCELLED (a late bank redirect cannot charge), not refunded', async () => {
    stripeMock.retrieve.mockResolvedValue({ id: 'pi_1', status: 'requires_action', amount: PI_AMOUNT, latest_charge: null });
    const { admin } = harness({ statuses: ['cancelled'], payment: { id: 'pay-1', method: 'card', status: 'pending', stripe_payment_intent_id: 'pi_1' } });
    const out = await settleCancelledBookingMoney(admin, BOOKING_ID);

    expect(stripeMock.cancel).toHaveBeenCalledWith('pi_1', { cancellation_reason: 'abandoned' }, {
      idempotencyKey: `urban-assist:booking:${BOOKING_ID}:cancel-intent:pi_1`,
    });
    expect(refundPaymentIntent).not.toHaveBeenCalled();
    expect(out.intentsCancelled).toBe(1);
  });

  it('a processing intent is left to its succeeded webhook', async () => {
    stripeMock.retrieve.mockResolvedValue({ id: 'pi_1', status: 'processing', amount: PI_AMOUNT, latest_charge: null });
    const { admin } = harness({ statuses: ['cancelled'], payment: { id: 'pay-1', method: 'card', status: 'pending', stripe_payment_intent_id: 'pi_1' } });
    const out = await settleCancelledBookingMoney(admin, BOOKING_ID);
    expect(out.awaitingSettlement).toBe(1);
    expect(refundPaymentIntent).not.toHaveBeenCalled();
    expect(stripeMock.cancel).not.toHaveBeenCalled();
  });

  it('refunds only what is still unrefunded after an earlier partial refund', async () => {
    stripeMock.retrieve.mockResolvedValue({ id: 'pi_1', status: 'succeeded', amount: PI_AMOUNT, latest_charge: { amount_refunded: 1500 } });
    const { admin } = harness({ statuses: ['cancelled'] });
    await settleCancelledBookingMoney(admin, BOOKING_ID);
    expect(refundPaymentIntent).toHaveBeenCalledWith('pi_1', 2500, `urban-assist:booking:${BOOKING_ID}:cancel-refund:pi_1:1500`);
  });

  it('wallet already returned (23505) is not an error, and the credit is still zeroed', async () => {
    const { admin, bookings } = harness({ statuses: ['cancelled'], walletError: { code: '23505', message: 'duplicate' } });
    const out = await settleCancelledBookingMoney(admin, BOOKING_ID);
    expect(out.walletReturnedPence).toBe(0);
    expect(bookings.update).toHaveBeenCalledWith({ wallet_applied_pence: 0 });
  });

  // The admin's deliberate partial Refund + cancel marks the booking; a customer
  // retry, provider replay or webhook must never top that refund up.
  it('never touches money an admin settled by hand (cancel_refund_manual)', async () => {
    const { admin, bookings, wallet } = harness({ statuses: [] });
    bookings.single.mockResolvedValueOnce({
      data: { id: BOOKING_ID, customer_id: CUSTOMER_ID, status: 'cancelled', wallet_applied_pence: WALLET, cancel_refund_manual: true },
      error: null,
    });
    const out = await settleCancelledBookingMoney(admin, BOOKING_ID);
    expect(out).toEqual({ walletReturnedPence: 0, refundedPence: 0, intentsCancelled: 0, awaitingSettlement: 0 });
    expect(wallet.insert).not.toHaveBeenCalled();
    expect(stripeMock.retrieve).not.toHaveBeenCalled();
    expect(refundPaymentIntent).not.toHaveBeenCalled();
  });

  it('a failed refund still notifies the provider first, and is audited', async () => {
    const { admin } = harness({ statuses: [] });
    (refundPaymentIntent as any).mockRejectedValueOnce(new Error('stripe_down'));
    const inserts: Array<[string, unknown]> = [];
    const from = admin.from as any;
    const orig = from.getMockImplementation();
    from.mockImplementation((t: string) => {
      const c = orig(t);
      if (t === 'audit_log' || t === 'notifications') {
        c.insert = vi.fn((row: unknown) => { inserts.push([t, row]); return c; });
      }
      return c;
    });
    // Give the booking a provider so a notification is due.
    const bookingsTable = orig('bookings');
    bookingsTable.single.mockReset();
    bookingsTable.single
      .mockResolvedValueOnce({ data: { id: BOOKING_ID, customer_id: CUSTOMER_ID, provider_id: 'prov-1', status: 'assigned', wallet_applied_pence: 0 }, error: null })
      .mockResolvedValueOnce({ data: { id: BOOKING_ID, customer_id: CUSTOMER_ID, status: 'cancelled', wallet_applied_pence: 0 }, error: null });

    await expect(cancelBooking(admin, { bookingId: BOOKING_ID, userId: CUSTOMER_ID })).rejects.toThrow('stripe_down');
    expect(inserts.map(([t]) => t)).toEqual(['notifications', 'audit_log']);
    expect(inserts[1][1]).toMatchObject({ action: 'booking.cancel_refund_failed', entity_id: BOOKING_ID });
  });

  it('refuses to settle a booking that is not cancelled', async () => {
    const { admin } = harness({ statuses: ['assigned'] });
    await expect(settleCancelledBookingMoney(admin, BOOKING_ID)).rejects.toThrow('booking_not_cancelled');
    expect(refundPaymentIntent).not.toHaveBeenCalled();
  });
});


describe('createBooking time guard (audit #15)', () => {
  it('refuses a past slot before touching the database', async () => {
    const admin = { from: vi.fn(), rpc: vi.fn() } as unknown as SupabaseClient;
    await expect(
      createBooking(admin, admin, {
        customerId: CUSTOMER_ID,
        serviceSkuId: 'sku-1',
        addressId: 'addr-1',
        scheduledAt: new Date(Date.now() - 60_000).toISOString(),
        paymentMethod: 'cash',
      } as never),
    ).rejects.toThrow('invalid_time');
    expect((admin as any).from).not.toHaveBeenCalled();
  });

  it('passes a deterministic idempotencyKey when creating the initial card PaymentIntent', async () => {
    vi.mocked(stripeConfigured).mockReturnValueOnce(true);
    vi.mocked(createBookingIntent).mockResolvedValueOnce({ id: 'pi_init_1', client_secret: 'cs_init_1' } as never);
    let insertedBooking: any = null;

    const from = (table: string) => {
      const c: any = {
        then: (res: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(res),
      };
      for (const m of ['select', 'eq', 'in']) c[m] = vi.fn(() => c);
      c.insert = vi.fn((row: any) => {
        if (table === 'bookings') insertedBooking = { id: 'b-init-1', short_code: 'UA-1', provider_id: null, ...row };
        return {
          select: () => ({ single: async () => ({ data: insertedBooking, error: null }) }),
          then: (res: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(res),
        };
      });
      c.single = vi.fn(async () => {
        if (table === 'service_skus') {
          return {
            data: { id: 'sku-1', name: 'Deep clean', min_price_pence: 5000, duration_mins: 60, subcategory: { category_id: 'cat-1' } },
            error: null,
          };
        }
        return { data: null, error: null };
      });
      c.maybeSingle = vi.fn(async () => {
        if (table === 'profiles') return { data: { is_blocked: false }, error: null };
        if (table === 'service_skus') return { data: { min_price_pence: 5000 }, error: null };
        if (table === 'addresses') return { data: { postcode: 'SW1A 1AA' }, error: null };
        return { data: null, error: null };
      });
      return c;
    };
    const admin = { from: vi.fn(from), rpc: vi.fn() } as unknown as SupabaseClient;

    const res = await createBooking(admin, admin, {
      customerId: CUSTOMER_ID,
      serviceSkuId: 'sku-1',
      addressId: 'addr-1',
      scheduledAt: new Date(Date.now() + 3_600_000).toISOString(),
      paymentMethod: 'card',
    } as never);

    expect(res.payment).toEqual({ method: 'card', clientSecret: 'cs_init_1' });
    expect(createBookingIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        bookingId: 'b-init-1',
        customerId: CUSTOMER_ID,
        amountPence: insertedBooking.total_pence,
        idempotencyKey: `urban-assist:booking:b-init-1:initial-intent:${insertedBooking.total_pence}`,
      }),
    );
  });
});

describe('confirmCashPayment (audit #16)', () => {
  const PROVIDER = 'prov-1';
  function clients(bookingStatus: string) {
    const update = vi.fn(() => ({ eq: () => ({ in: async () => ({ error: null }) }) }));
    const db = {
      from: () => ({
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: {
                id: 'pay-1',
                booking_id: BOOKING_ID,
                method: 'cash',
                status: 'pending',
                bookings: { customer_id: CUSTOMER_ID, provider_id: PROVIDER, status: bookingStatus },
              },
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;
    const admin = { from: () => ({ update }) } as unknown as SupabaseClient;
    return { db, admin, update };
  }

  it('refuses the customer marking their own cash booking paid', async () => {
    const { db, admin, update } = clients('completed');
    await expect(confirmCashPayment(db, admin, { bookingId: BOOKING_ID, userId: CUSTOMER_ID })).rejects.toThrow('forbidden');
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses the provider before the job has started', async () => {
    const { db, admin, update } = clients('confirmed');
    await expect(confirmCashPayment(db, admin, { bookingId: BOOKING_ID, userId: PROVIDER })).rejects.toThrow('not_started');
    expect(update).not.toHaveBeenCalled();
  });

  it('lets the assigned provider record cash once the job is under way', async () => {
    const { db, admin, update } = clients('in_progress');
    await confirmCashPayment(db, admin, { bookingId: BOOKING_ID, userId: PROVIDER });
    expect(update).toHaveBeenCalledTimes(1);
  });
});
