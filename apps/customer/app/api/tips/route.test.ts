import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const limit = vi.fn();
const createTipIntent = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser }, from: sessionFrom })),
  createServiceRole: vi.fn(() => ({ from: serviceFrom })),
}));
vi.mock('@urban-assist/integrations/stripe', () => ({ createTipIntent }));
vi.mock('@urban-assist/integrations/redis', () => ({
  paymentIntentRateLimit: () => ({ limit }),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));

const { POST } = await import('./route');

type Row = Record<string, unknown>;

const tables = new Map<string, Row[]>();

function builder(table: string) {
  const rows = () => tables.get(table) ?? [];
  const b: any = {
    select: () => b,
    eq: () => b,
    single: () =>
      Promise.resolve({ data: rows()[0] ?? null, error: rows().length ? null : new Error('no rows') }),
    maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null, error: null }),
  };
  return b;
}
function serviceFrom(table: string) {
  return builder(table);
}
function sessionFrom(table: string) {
  return builder(table);
}

function post(body: unknown) {
  return POST(
    new Request('http://local/api/tips', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
  );
}

describe('POST /api/tips boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tables.clear();
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
    limit.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    createTipIntent.mockResolvedValue({ id: 'pi_1', client_secret: 'secret' });
  });

  it('returns 429 with Retry-After when rate limited', async () => {
    limit.mockResolvedValueOnce({ success: false, reset: Date.now() + 120_000 });

    const res = await post({ booking_id: 'b0000000-0000-4000-8000-000000000001', amount_pence: 200 });

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(createTipIntent).not.toHaveBeenCalled();
  });

  it('returns 401 without a session and never reaches Stripe', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post({ booking_id: 'b0000000-0000-4000-8000-000000000001', amount_pence: 200 });

    expect(res.status).toBe(401);
    expect(createTipIntent).not.toHaveBeenCalled();
  });

  it('rejects a tip below the £1 floor', async () => {
    const res = await post({ booking_id: 'b0000000-0000-4000-8000-000000000001', amount_pence: 99 });

    expect(res.status).toBe(400);
    expect(createTipIntent).not.toHaveBeenCalled();
  });

  it('returns 403 when the booking belongs to another customer', async () => {
    tables.set('bookings', [
      {
        id: 'b0000000-0000-4000-8000-000000000001',
        customer_id: 'customer-other',
        provider_id: 'provider-1',
      },
    ]);

    const res = await post({ booking_id: 'b0000000-0000-4000-8000-000000000001', amount_pence: 200 });

    expect(res.status).toBe(403);
    expect(createTipIntent).not.toHaveBeenCalled();
  });

  it('refuses to route money when the provider has no payout account on either record', async () => {
    tables.set('bookings', [
      {
        id: 'b0000000-0000-4000-8000-000000000001',
        customer_id: 'customer-1',
        provider_id: 'provider-1',
      },
    ]);
    tables.set('profiles', [{ id: 'provider-1', stripe_account_id: null }]);

    const res = await post({ booking_id: 'b0000000-0000-4000-8000-000000000001', amount_pence: 200 });

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'provider_not_setup_for_payouts' });
    expect(createTipIntent).not.toHaveBeenCalled();
  });

  // profiles.stripe_account_id is the system of record — payouts.ts writes it there
  // on Connect onboarding. The provider_sensitive_details copy this test used to
  // assert was never written by anything and was dropped in 20260831192630.
  it('routes the intent to the provider account on the profile', async () => {
    tables.set('bookings', [
      {
        id: 'b0000000-0000-4000-8000-000000000001',
        customer_id: 'customer-1',
        provider_id: 'provider-1',
      },
    ]);
    tables.set('profiles', [{ id: 'provider-1', stripe_account_id: 'acct_123' }]);

    const res = await post({ booking_id: 'b0000000-0000-4000-8000-000000000001', amount_pence: 200 });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ clientSecret: 'secret', paymentIntentId: 'pi_1' });
    expect(createTipIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        bookingId: 'b0000000-0000-4000-8000-000000000001',
        customerId: 'customer-1',
        providerStripeAccountId: 'acct_123',
        amountPence: 200,
      }),
    );
  });
});
