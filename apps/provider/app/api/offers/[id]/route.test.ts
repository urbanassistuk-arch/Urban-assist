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

function patch(body: unknown) {
  return PATCH(
    new Request('http://local/api/offers/offer-1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id: 'offer-1' }) },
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
});
