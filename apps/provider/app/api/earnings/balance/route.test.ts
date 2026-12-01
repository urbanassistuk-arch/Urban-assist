import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const FALLBACK_BPS = 1500;

type DbResult = { data: unknown; error: null };
type Resolve = (value: DbResult) => unknown;

function chain(data: unknown) {
  const builder = {
    select: vi.fn(function (this: ReturnType<typeof chain>) {
      return this;
    }),
    eq: vi.fn(function (this: ReturnType<typeof chain>) {
      return this;
    }),
    // platform_settings read: no row → set-off off.
    maybeSingle: vi.fn(async () => ({ data: null, error: null })),
    then: (resolve: Resolve) => resolve({ data, error: null }),
  };
  return builder;
}

type Builder = ReturnType<typeof chain>;

function feed(builder: Builder, data: unknown) {
  builder.then = ((resolve: Resolve) => resolve({ data, error: null })) as Builder['then'];
}

const bookingsChain = chain([]);
const payoutsChain = chain([]);
const ledgerRpc = vi.fn(async (): Promise<{ data: unknown; error: null }> => ({ data: [], error: null }));
let userRole: string | null = 'provider';

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: userRole ? { role: userRole } : null,
            error: null,
          }),
        }),
      }),
    }),
  })),
  createServiceRole: vi.fn(() => ({
    from: vi.fn((table: string) => (table === 'bookings' ? bookingsChain : payoutsChain)),
    rpc: ledgerRpc,
  })),
}));
vi.mock('../../../../lib/provider-data', async (importOriginal) => {
  const actual = await importOriginal<object>();
  return {
    ...actual,
    loadCommissionRates: vi.fn(async () => () => FALLBACK_BPS),
  };
});

const { GET } = await import('./route');

const card = { method: 'card', status: 'succeeded' };

function booking(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'b0000000-0000-4000-8000-000000000001',
    price_pence: 10_000,
    total_pence: 10_000,
    category_id: 'c0000000-0000-4000-8000-000000000001',
    payout_held_at: null,
    payments: [card],
    ...overrides,
  };
}

function payout(bookingId: string, status: string, leaseInFuture: boolean) {
  return {
    booking_id: bookingId,
    amount_pence: 8500,
    status,
    lease_expires_at: leaseInFuture
      ? new Date(Date.now() + 10 * 60 * 1000).toISOString()
      : null,
  };
}

describe('GET /api/earnings/balance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRole = 'provider';
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
    feed(bookingsChain, []);
    feed(payoutsChain, []);
    ledgerRpc.mockResolvedValue({ data: [], error: null });
  });

  it('returns 403 for a customer session', async () => {
    userRole = 'customer';

    const res = await GET();

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(ledgerRpc).not.toHaveBeenCalled();
  });

  it('reports the cash commission owed for this provider only, never negative', async () => {
    ledgerRpc.mockResolvedValue({ data: [{ owed_pence: 1_250 }], error: null });
    expect((await (await GET()).json()).commission_owed_pence).toBe(1_250);
    expect(ledgerRpc).toHaveBeenCalledWith('provider_ledger_balances', { p_provider_id: 'provider-1' });

    // Over-settled (credit) and no ledger rows both read as nothing owed.
    ledgerRpc.mockResolvedValue({ data: [{ owed_pence: -300 }], error: null });
    expect((await (await GET()).json()).commission_owed_pence).toBe(0);
    ledgerRpc.mockResolvedValue({ data: [], error: null });
    expect((await (await GET()).json()).commission_owed_pence).toBe(0);
  });

  it('returns 401 without a session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await GET();

    expect(res.status).toBe(401);
  });

  it('counts only settled-card, unheld, unleased bookings net of commission', async () => {
    const releasable = booking();
    const cashOnly = booking({
      id: 'b0000000-0000-4000-8000-000000000002',
      payments: [{ method: 'cash', status: 'succeeded' }],
    });
    const unsettledCard = booking({
      id: 'b0000000-0000-4000-8000-000000000003',
      payments: [{ method: 'card', status: 'pending' }],
    });
    const refunded = booking({
      id: 'b0000000-0000-4000-8000-000000000004',
      payments: [{ method: 'card', status: 'refunded' }],
    });
    const held = booking({
      id: 'b0000000-0000-4000-8000-000000000005',
      payout_held_at: '2026-08-01T00:00:00Z',
    });
    const processing = booking({
      id: 'b0000000-0000-4000-8000-000000000006',
      payments: [
        { method: 'card', status: 'failed' },
        card,
      ],
    });
    feed(bookingsChain, [releasable, cashOnly, unsettledCard, refunded, held, processing]);
    feed(payoutsChain, [payout(processing.id, 'pending', true)]);

    const res = await GET();
    const body = await res.json();

    expect(body.balance_pence).toBe(8_500);
    // Splits stay available for every completed booking regardless of payability.
    expect(Object.keys(body.splits)).toHaveLength(6);
  });

  it('excludes paid-out bookings but keeps failed payouts claimable', async () => {
    const paidOut = booking({ id: 'b0000000-0000-4000-8000-000000000002' });
    const failedPayout = booking({ id: 'b0000000-0000-4000-8000-000000000003' });
    feed(bookingsChain, [booking(), paidOut, failedPayout]);
    feed(payoutsChain, [
      payout(paidOut.id, 'paid', false),
      payout(failedPayout.id, 'failed', false),
    ]);

    const res = await GET();
    const body = await res.json();

    // Only the fresh and failed-payout bookings are claimable (2 × 8500). The
    // paid-out booking contributes on neither side of the ledger.
    expect(body.balance_pence).toBe(17_000);
  });

  it('releases an expired claim lease back into the balance', async () => {
    const staleLease = booking({ id: 'b0000000-0000-4000-8000-000000000002' });
    const builder = bookingsChain;
    feed(builder, [staleLease]);
    const po = payout(staleLease.id, 'pending', true);
    po.lease_expires_at = new Date(Date.now() - 60 * 1000).toISOString();
    feed(payoutsChain, [po]);

    const res = await GET();
    const body = await res.json();

    expect(body.balance_pence).toBe(8_500);
  });

  // Audit #3: the balance must equal what claim_booking_payout pays, which is now
  // refund-aware (public.payout_entitlement_pence). £100 job at 15% → £85; half the
  // card cash refunded (£50 of £100) → basis £50 → £42.50.
  it('reduces the balance by the ex-VAT share of card cash refunded or lost to a dispute', async () => {
    const partiallyRefunded = booking({ payments: [{ ...card, refunded_pence: 5_000, dispute_lost_pence: 0 }] });
    feed(bookingsChain, [partiallyRefunded]);
    feed(payoutsChain, []);

    const body = await (await GET()).json();
    expect(body.balance_pence).toBe(4_250);
    expect(body.splits[partiallyRefunded.id].net_pence).toBe(4_250);
  });

  it('never reports a negative balance when payouts exceed earnings', async () => {
    feed(bookingsChain, []);
    feed(payoutsChain, [
      { booking_id: null, amount_pence: 5_000, status: 'paid', lease_expires_at: null },
    ]);

    const res = await GET();
    const body = await res.json();

    expect(body.balance_pence).toBe(0);
  });
});
