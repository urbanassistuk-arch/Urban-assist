import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('@urban-assist/domain/matching', () => ({ sendNextOffer: vi.fn() }));
vi.mock('@urban-assist/domain/analytics', () => ({ track: vi.fn() }));
vi.mock('@urban-assist/integrations/firebase', () => ({
  appendBookingStatus: vi.fn(),
}));
vi.mock('@urban-assist/integrations/stripe', () => ({
  createBookingIntent: vi.fn(),
  refundPaymentIntent: vi.fn(),
  stripeConfigured: vi.fn(() => false),
}));

import { cancelBooking, computeNetServicePrice, retryMatching } from './booking-service';
import { sendNextOffer } from '@urban-assist/domain/matching';
import { appendBookingStatus } from '@urban-assist/integrations/firebase';
import { refundPaymentIntent } from '@urban-assist/integrations/stripe';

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
 * The cancellation refund path, which two separate bugs used to share: the wallet
 * credit was never returned, and an undisclosed £10 fee was skimmed off any
 * cancellation inside 24 hours. One booking exercises both — scheduled two hours
 * out, paid part-wallet part-card.
 */
describe('cancelBooking refunds', () => {
  const PAYMENT_PENCE = 4000;
  const WALLET_PENCE = 1000;

  function makeTable(rows: Record<string, unknown>) {
    const client: any = {
      // Awaiting a bare `.eq()` (an update with no .select()) must resolve.
      then: (res: (v: unknown) => unknown) => Promise.resolve({ error: null }).then(res),
    };
    for (const method of ['select', 'update', 'insert', 'delete', 'eq', 'in']) {
      client[method] = vi.fn(() => client);
    }
    client.single = vi.fn(() => Promise.resolve(rows.single ?? { data: null, error: null }));
    client.maybeSingle = vi.fn(() => Promise.resolve(rows.maybeSingle ?? { data: null, error: null }));
    return client;
  }

  function makeCancelAdmin() {
    const bookings = makeTable({
      single: {
        data: {
          id: BOOKING_ID,
          customer_id: CUSTOMER_ID,
          provider_id: null,
          status: 'assigned',
          // Inside the old 24-hour fee window.
          scheduled_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
          wallet_applied_pence: WALLET_PENCE,
        },
        error: null,
      },
      maybeSingle: { data: { id: BOOKING_ID }, error: null },
    });
    const payments = makeTable({
      single: {
        data: {
          id: 'pay-1',
          method: 'card',
          status: 'succeeded',
          stripe_payment_intent_id: 'pi_1',
          amount_pence: PAYMENT_PENCE,
        },
        error: null,
      },
    });
    const wallet = makeTable({});
    const tables: Record<string, any> = {
      bookings,
      payments,
      wallet_ledger: wallet,
      booking_offers: makeTable({}),
      notifications: makeTable({}),
    };
    const admin = { from: vi.fn((t: string) => tables[t] ?? makeTable({})) };
    return { admin: admin as unknown as SupabaseClient, bookings, payments, wallet };
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the wallet credit and refunds the card in full', async () => {
    const { admin, wallet } = makeCancelAdmin();

    await cancelBooking(admin, { bookingId: BOOKING_ID, userId: CUSTOMER_ID });

    expect(wallet.insert).toHaveBeenCalledWith({
      profile_id: CUSTOMER_ID,
      amount_pence: WALLET_PENCE,
      reason: 'booking_spend_refund',
      booking_id: BOOKING_ID,
    });
    // No second argument: a partial amount here means a fee was skimmed.
    expect(refundPaymentIntent).toHaveBeenCalledWith('pi_1');
  });
});
