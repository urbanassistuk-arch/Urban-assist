import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const roleMaybeSingle = vi.fn();
const respondToOffer = vi.fn();

vi.mock('@urban-assist/db/server', () => {
  const mkFrom = (table: string) => {
    const b: any = {
      select: () => b,
      eq: () => b,
      in: () => b,
      update: () => b,
      maybeSingle: async () =>
        table === 'profiles'
          ? roleMaybeSingle()
          : { data: { id: 'a0000000-0000-4000-8000-000000000001', provider_id: 'prov-1', booking_id: 'b1', status: 'pending', service_id: 's1' }, error: null },
      single: async () => ({
        data: { id: 'a0000000-0000-4000-8000-000000000001', provider_id: 'prov-1', booking_id: 'b1', status: 'pending' },
        error: null,
      }),
    };
    return b;
  };
  return {
    getSupabaseServer: async () => ({ auth: { getUser }, from: mkFrom }),
    createServiceRole: () => ({ from: mkFrom }),
  };
});

vi.mock('@urban-assist/domain', () => ({
  respondToOffer: (...args: unknown[]) => respondToOffer(...args),
  track: vi.fn(),
}));

vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: async () => ({ success: true }) }),
  offerRespondRateLimit: () => ({ limit: async () => ({ success: true }) }),
}));

const { PATCH } = await import('./route');
const OFFER_ID = 'a0000000-0000-4000-8000-000000000001';

describe('PATCH /api/offers/[id] JSON & error safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'prov-1' } } });
    roleMaybeSingle.mockResolvedValue({ data: { role: 'provider' }, error: null });
  });

  it('400s with invalid_json on malformed JSON', async () => {
    const res = await PATCH(
      new Request(`http://local/api/offers/${OFFER_ID}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
      { params: Promise.resolve({ id: OFFER_ID }) },
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw DB errors while preserving safe training gate prose', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      respondToOffer.mockRejectedValueOnce(new Error('column "provider_offers_lock" does not exist'));
      const dbRes = await PATCH(
        new Request(`http://local/api/offers/${OFFER_ID}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ accept: true }),
        }) as any,
        { params: Promise.resolve({ id: OFFER_ID }) },
      );
      expect(respondToOffer).toHaveBeenCalledTimes(1);
      expect(dbRes.status).toBeGreaterThanOrEqual(400);
      const dbBody = await dbRes.json();
      expect(JSON.stringify(dbBody)).not.toContain('provider_offers_lock');
      expect(dbBody).toEqual({ error: 'failed' });

      respondToOffer.mockRejectedValueOnce(new Error('Complete your mandatory training before accepting jobs.'));
      const proseRes = await PATCH(
        new Request(`http://local/api/offers/${OFFER_ID}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ accept: true }),
        }) as any,
        { params: Promise.resolve({ id: OFFER_ID }) },
      );
      expect(respondToOffer).toHaveBeenCalledTimes(2);
      expect(proseRes.status).toBeGreaterThanOrEqual(400);
      await expect(proseRes.json()).resolves.toEqual({
        error: 'Complete your mandatory training before accepting jobs.',
      });
    } finally {
      errSpy.mockRestore();
    }
  });
});
