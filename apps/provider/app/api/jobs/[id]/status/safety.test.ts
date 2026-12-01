import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const roleMaybeSingle = vi.fn();
const applyProviderJobEvent = vi.fn();

vi.mock('@urban-assist/db/server', () => {
  const b: any = {
    select: () => b,
    eq: () => b,
    update: () => b,
    maybeSingle: () => roleMaybeSingle(),
    single: async () => ({ data: null, error: null }),
  };
  return {
    getSupabaseServer: async () => ({ auth: { getUser }, from: () => b }),
    createServiceRole: () => ({ from: () => b }),
  };
});

vi.mock('@urban-assist/domain', () => ({
  applyProviderJobEvent: (...args: unknown[]) => applyProviderJobEvent(...args),
  settleCancelledBookingMoney: vi.fn(),
}));

vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: async () => ({ success: true }) }),
  jobStartCodeRateLimit: () => ({ limit: async () => ({ success: true }) }),
  rateLimited: () => new Response(JSON.stringify({ error: 'too_many_requests' }), { status: 429 }),
}));

vi.mock('@urban-assist/integrations/firebase', () => ({
  appendBookingStatus: vi.fn(),
}));

const { PATCH } = await import('./route');
const JOB_ID = 'b0000000-0000-4000-8000-000000000001';

describe('PATCH /api/jobs/[id]/status safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'prov-1' } } });
    roleMaybeSingle.mockResolvedValue({ data: { role: 'provider' }, error: null });
  });

  it('400s with invalid_json on malformed JSON', async () => {
    const res = await PATCH(
      new Request(`http://local/api/jobs/${JOB_ID}/status`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
      { params: Promise.resolve({ id: JOB_ID }) },
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw database errors from applyProviderJobEvent', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      applyProviderJobEvent.mockRejectedValueOnce(new Error('column "provider_payout_key" does not exist'));
      const res = await PATCH(
        new Request(`http://local/api/jobs/${JOB_ID}/status`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: 'on_the_way' }),
        }) as any,
        { params: Promise.resolve({ id: JOB_ID }) },
      );
      expect(applyProviderJobEvent).toHaveBeenCalledTimes(1);
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: 'status_update_failed' });
    } finally {
      errSpy.mockRestore();
    }
  });
});
