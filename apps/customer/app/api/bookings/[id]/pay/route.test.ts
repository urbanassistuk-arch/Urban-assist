import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const from = vi.fn();
const limitPay = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({ from })),
}));
vi.mock('@urban-assist/integrations/stripe', () => ({
  createBookingIntent: vi.fn(),
  stripe: vi.fn(),
  stripeConfigured: vi.fn(),
}));
vi.mock('@urban-assist/integrations/redis', () => ({
  paymentIntentRateLimit: () => ({ limit: limitPay }),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));

const { POST } = await import('./route');
const stripeMod = await import('@urban-assist/integrations/stripe');

function post() {
  return POST(
    new Request('http://local/api/bookings/b0000000-0000-4000-8000-000000000001/pay', {
      method: 'POST',
    }),
    {
      params: Promise.resolve({ id: 'b0000000-0000-4000-8000-000000000001' }),
    },
  );
}

describe('customer booking payment authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
    limitPay.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
  });

  it('returns 401 without a session and performs no payment read/write', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post();

    expect(res.status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });

  it('returns 429 with Retry-After when paymentIntentRateLimit triggers', async () => {
    limitPay.mockResolvedValueOnce({ success: false, reset: Date.now() + 120_000 });

    const res = await post();

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(from).not.toHaveBeenCalled();
  });
});

describe('POST /api/bookings/[id]/pay intent reuse', () => {
  const stripeMock = vi.mocked(stripeMod.stripe);
  const stripeConfiguredMock = vi.mocked(stripeMod.stripeConfigured);
  const createBookingIntentMock = vi.mocked(stripeMod.createBookingIntent);

  const bookingRow = {
    id: 'b0000000-0000-4000-8000-000000000001',
    customer_id: 'customer-1',
    short_code: 'AB12',
    status: 'pending_match',
    payment_method: 'card',
  };
  const paymentRow = {
    id: 'pay-1',
    status: 'pending',
    amount_pence: 2500,
    stripe_payment_intent_id: 'pi_1',
  };
  const healGuard = vi.fn((_col: string, _from: string[]) => Promise.resolve({ error: null }));
  const update = vi.fn((_patch: Record<string, unknown>) => ({ eq: () => ({ in: healGuard }) }));

  beforeEach(() => {
    vi.clearAllMocks();
    paymentRow.status = 'pending';
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
    limitPay.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    stripeConfiguredMock.mockReturnValue(true);
    from.mockImplementation((table: string) => {
      if (table === 'bookings') {
        return {
          select: () => ({
            eq: () => ({ single: () => Promise.resolve({ data: bookingRow }) }),
          }),
        };
      }
      if (table === 'payments') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                order: () => ({
                  limit: () => ({ single: () => Promise.resolve({ data: paymentRow }) }),
                }),
              }),
            }),
          }),
          update,
        };
      }
      throw new Error(`unexpected table ${table}`);
    });
  });

  it('stands down to pending when the intent is still processing (no double-confirm)', async () => {
    stripeMock.mockReturnValue({
      paymentIntents: { retrieve: async () => ({ status: 'processing' }) },
    } as never);

    const res = await post();

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ status: 'processing' });
    expect(createBookingIntentMock).not.toHaveBeenCalled();
  });

  it('reuses a still-confirmable intent after a failed attempt', async () => {
    stripeMock.mockReturnValue({
      paymentIntents: {
        retrieve: async () => ({ status: 'requires_payment_method', client_secret: 'cs_reuse' }),
      },
    } as never);

    const res = await post();

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ clientSecret: 'cs_reuse' });
    expect(createBookingIntentMock).not.toHaveBeenCalled();
  });

  it('keys the replacement intent so a double click cannot create two (audit #12)', async () => {
    stripeMock.mockReturnValue({
      paymentIntents: { retrieve: async () => ({ status: 'canceled' }) },
    } as never);
    createBookingIntentMock.mockResolvedValue({ id: 'pi_new', client_secret: 'cs_new' } as never);

    await post();
    await post();

    const keys = createBookingIntentMock.mock.calls.map((c) => c[0].idempotencyKey);
    expect(keys[0]).toMatch(/^urban-assist:payment:/);
    expect(keys[1]).toBe(keys[0]);
  });

  it('never revives a refunded payment, even though its intent still reads succeeded', async () => {
    paymentRow.status = 'refunded';
    stripeMock.mockReturnValue({
      paymentIntents: { retrieve: async () => ({ status: 'succeeded' }) },
    } as never);

    const res = await post();

    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toEqual({ error: 'payment_refunded' });
    expect(update).not.toHaveBeenCalled();
    expect(createBookingIntentMock).not.toHaveBeenCalled();
  });

  it('heals a missed webhook with a conditional write that excludes refunded', async () => {
    stripeMock.mockReturnValue({
      paymentIntents: { retrieve: async () => ({ status: 'succeeded' }) },
    } as never);

    const res = await post();

    await expect(res.json()).resolves.toEqual({ status: 'succeeded' });
    expect(update).toHaveBeenCalledWith({ status: 'succeeded' });
    expect(healGuard).toHaveBeenCalledWith('status', ['pending', 'authorized', 'failed']);
  });
});
