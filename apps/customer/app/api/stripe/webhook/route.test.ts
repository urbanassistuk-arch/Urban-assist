import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const constructEvent = vi.fn();
const from = vi.fn();

vi.mock('@urban-assist/integrations/stripe', () => ({
  stripe: () => ({ webhooks: { constructEvent } }),
}));
vi.mock('@urban-assist/db/server', () => ({
  createServiceRole: () => ({ from }),
}));
vi.mock('@urban-assist/domain/analytics', () => ({ track: vi.fn() }));
vi.mock('@urban-assist/domain/bookings', () => ({ settleCancelledBookingMoney: vi.fn() }));

const { POST } = await import('./route');
const { settleCancelledBookingMoney } = await import('@urban-assist/domain/bookings');

function eventsTable(impl: {
  insertResult?: { error: { code: string } | null };
  existing?: { processed_at: string | null; received_at: string };
}) {
  return (table: string) => {
    if (table !== 'stripe_webhook_events') throw new Error(`unexpected table ${table}`);
    const b = {
      insert: vi.fn(() =>
        Promise.resolve(impl.insertResult ?? { error: null }),
      ),
      update: () => ({
        eq: () => Promise.resolve({ error: null }),
        eq2: undefined,
      }),
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: impl.existing ?? null, error: null }),
        }),
      }),
    };
    // update(...).eq(...).is(...) chain used by stale-claim takeover
    (b.update() as any).eq = () => ({
      eq: () => ({ is: () => Promise.resolve({ data: null, error: null }) }),
    });
    return b;
  };
}

function post(headers: Record<string, string>, body: string) {
  return POST(
    new Request('http://local/api/stripe/webhook', { method: 'POST', headers, body }) as any,
  );
}

describe('POST /api/stripe/webhook signature gate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('rejects an unsigned request before any verification or claim', async () => {
    const res = await post({ 'content-type': 'application/json' }, '{}');

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'no_sig' });
    expect(constructEvent).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it('fails closed with 500 when no webhook secret is configured', async () => {
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', '');

    const res = await post({ 'stripe-signature': 'sig' }, '{}');

    expect(res.status).toBe(500);
    expect(constructEvent).not.toHaveBeenCalled();
  });

  it('rejects a bad signature as 400 and never claims the event', async () => {
    constructEvent.mockImplementation(() => {
      throw new Error('No signatures found matching the expected signature');
    });

    const res = await post({ 'stripe-signature': 'forged' }, '{}');

    expect(res.status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });

  it('claims a fresh event, runs handlers, and marks it processed', async () => {
    from.mockImplementation(eventsTable({}));
    constructEvent.mockReturnValue({
      id: 'evt_1',
      type: 'payment_intent.amount_capturable_updated',
      data: { object: {} },
    });

    const res = await post({ 'stripe-signature': 'sig' }, '{}');

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ received: true });
    expect(from).toHaveBeenCalledWith('stripe_webhook_events');
  });

  it('answers an already-processed event as deduped without re-running handlers', async () => {
    from.mockImplementation(
      eventsTable({
        insertResult: { error: { code: '23505' } },
        existing: { processed_at: new Date().toISOString(), received_at: new Date().toISOString() },
      }),
    );
    constructEvent.mockReturnValue({ id: 'evt_dup', type: 'unknown', data: { object: {} } });

    const res = await post({ 'stripe-signature': 'sig' }, '{}');

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ received: true, deduped: true });
  });

  it('returns 409 while another attempt still holds an unprocessed claim', async () => {
    from.mockImplementation(
      eventsTable({
        insertResult: { error: { code: '23505' } },
        existing: { processed_at: null, received_at: new Date().toISOString() },
      }),
    );
    constructEvent.mockReturnValue({ id: 'evt_live', type: 'unknown', data: { object: {} } });

    const res = await post({ 'stripe-signature': 'sig' }, '{}');

    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toEqual({ error: 'event_in_flight' });
  });
});

describe('POST /api/stripe/webhook payment-intent settlement', () => {
  const paymentUpdates: { data: unknown; statuses: unknown }[] = [];
  let paymentCount = 1;
  let bookingStatus = 'assigned';

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_test');
    paymentUpdates.length = 0;
    paymentCount = 1;
    bookingStatus = 'assigned';
    from.mockImplementation((table: string) => {
      if (table === 'payments') {
        return {
          // Post-success lookup: is the booking behind this intent already cancelled?
          select: () => ({
            eq: () => ({
              maybeSingle: () =>
                Promise.resolve({ data: { booking_id: 'booking-1', bookings: { status: bookingStatus } }, error: null }),
            }),
          }),
          update: (data: unknown) => ({
            eq: () => ({
              in: (_col: string, statuses: unknown) => {
                paymentUpdates.push({ data, statuses });
                return Promise.resolve({ error: null, count: paymentCount });
              },
            }),
          }),
        };
      }
      if (table !== 'stripe_webhook_events') throw new Error(`unexpected table ${table}`);
      return {
        insert: () => Promise.resolve({ error: null }),
        update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      };
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function paymentIntentEvent(type: string) {
    constructEvent.mockReturnValue({
      id: `evt_${type}`,
      type,
      data: {
        object: {
          id: 'pi_1',
          amount: 2500,
          metadata: { booking_id: 'booking-1', customer_profile_id: 'customer-1' },
        },
      },
    });
  }

  it('succeeded heals a failed row (retry on the same intent)', async () => {
    paymentIntentEvent('payment_intent.succeeded');

    const res = await post({ 'stripe-signature': 'sig' }, '{}');

    expect(res.status).toBe(200);
    expect(paymentUpdates).toHaveLength(1);
    expect(paymentUpdates[0]).toEqual({
      data: { status: 'succeeded' },
      statuses: ['pending', 'authorized', 'failed'],
    });
  });

  it('does not settle money for a live booking', async () => {
    paymentIntentEvent('payment_intent.succeeded');
    await post({ 'stripe-signature': 'sig' }, '{}');
    expect(settleCancelledBookingMoney).not.toHaveBeenCalled();
  });

  // Audit #5: a late success (bank redirect) on a booking the customer already
  // cancelled must be refunded, not kept.
  it('refunds a payment that succeeds AFTER the booking was cancelled', async () => {
    bookingStatus = 'cancelled';
    paymentIntentEvent('payment_intent.succeeded');

    const res = await post({ 'stripe-signature': 'sig' }, '{}');

    expect(res.status).toBe(200);
    expect(settleCancelledBookingMoney).toHaveBeenCalledWith(expect.anything(), 'booking-1');
  });

  // A retry after the settle threw: the payment row is already 'succeeded', so the
  // status update matches 0 rows — the settle must still run.
  it('still settles on a retry when the payment row is already succeeded (0 rows updated)', async () => {
    bookingStatus = 'cancelled';
    paymentCount = 0;
    paymentIntentEvent('payment_intent.succeeded');

    const res = await post({ 'stripe-signature': 'sig' }, '{}');

    expect(res.status).toBe(200);
    expect(settleCancelledBookingMoney).toHaveBeenCalledWith(expect.anything(), 'booking-1');
  });

  it('processing leaves the row pending for the webhook to settle', async () => {
    paymentIntentEvent('payment_intent.processing');

    const res = await post({ 'stripe-signature': 'sig' }, '{}');

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ received: true });
    expect(paymentUpdates).toHaveLength(0);
  });
});
