import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const expireOfferIfStale = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({ from: fromTable })),
}));
vi.mock('@urban-assist/domain/matching', () => ({ expireOfferIfStale }));

const { POST } = await import('./route');

type Row = Record<string, unknown>;
let offers: Row[] = [];

function fromTable(table: string) {
  const rows = () => (table === 'booking_offers' ? offers : []);
  return {
    select: () => ({
      eq: () => ({
        maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null, error: null }),
      }),
    }),
  };
}

const OFFER_ID = '20000000-0000-4000-8000-000000000001';

beforeEach(() => {
  offers = [];
  getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  expireOfferIfStale.mockResolvedValue({ changed: true });
});

function post(id: string) {
  return POST(new Request('http://local/x', { method: 'POST' }) as any, {
    params: Promise.resolve({ id }),
  });
}

describe('POST /api/provider offers/[id]/expire', () => {
  it('returns 404 for an unknown offer without cascading', async () => {
    const res = await post(OFFER_ID);

    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({ error: 'offer_not_found' });
    expect(expireOfferIfStale).not.toHaveBeenCalled();
  });

  it('refuses to expire another provider’s offer — a stranger must not be able to force the cascade on', async () => {
    offers = [{ id: OFFER_ID, provider_id: 'provider-other' }];

    const res = await post(OFFER_ID);

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(expireOfferIfStale).not.toHaveBeenCalled();
  });

  it('expires the caller’s own stale offer', async () => {
    offers = [{ id: OFFER_ID, provider_id: 'provider-1' }];

    const res = await post(OFFER_ID);

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ changed: true });
    expect(expireOfferIfStale).toHaveBeenCalledWith(expect.anything(), OFFER_ID);
  });

  it('scrubs raw database errors to failed_to_expire_offer', async () => {
    offers = [{ id: OFFER_ID, provider_id: 'provider-1' }];
    expireOfferIfStale.mockRejectedValueOnce(new Error('relation "booking_offers" deadlock detected'));

    const res = await post(OFFER_ID);

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'failed_to_expire_offer' });
  });
});
