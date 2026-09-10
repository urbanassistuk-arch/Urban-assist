import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const respondToOffer = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/domain', () => ({ respondToOffer: vi.fn((...args) => respondToOffer(...args)), track: vi.fn() }));
vi.mock('@urban-assist/integrations/redis', () => ({
  offerRespondRateLimit: vi.fn(() => ({ limit: vi.fn(async () => ({ success: true })) })),
}));

const { PATCH } = await import('./route');

const OFFER_ID = 'c0000000-0000-4000-8000-000000000001';

function patch(body: unknown, id: string = OFFER_ID) {
  return PATCH(
    new Request(`http://local/api/offers/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id }) },
  );
}

describe('provider offer authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  });

  it('returns 401 without a session and performs no offer mutation', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await patch({ accept: true });

    expect(res.status).toBe(401);
    expect(respondToOffer).not.toHaveBeenCalled();
  });

  it('delegates ownership enforcement to the domain boundary', async () => {
    respondToOffer.mockRejectedValueOnce(new Error('forbidden'));

    const res = await patch({ accept: true });

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(respondToOffer).toHaveBeenCalledTimes(1);
  });

  it('returns 404 for a malformed offer id without touching the domain', async () => {
    const res = await patch({ accept: true }, 'not-a-uuid');

    expect(res.status).toBe(404);
    expect(respondToOffer).not.toHaveBeenCalled();
  });
});
