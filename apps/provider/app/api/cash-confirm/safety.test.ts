import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const confirmCashPayment = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: async () => ({ auth: { getUser } }),
  createServiceRole: () => ({}),
}));

vi.mock('@urban-assist/domain', () => ({
  confirmCashPayment: (...args: unknown[]) => confirmCashPayment(...args),
}));

vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: async () => ({ success: true }) }),
}));

const { POST } = await import('./route');

describe('POST /api/cash-confirm safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'prov-1' } } });
  });

  it('400s with invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/cash-confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw DB error messages', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      confirmCashPayment.mockRejectedValueOnce(
        new Error('column "cash_collected_pence" violates check constraint'),
      );
      const res = await POST(
        new Request('http://local/api/cash-confirm', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ booking_id: 'b0000000-0000-4000-8000-000000000001' }),
        }) as any,
      );
      expect(confirmCashPayment).toHaveBeenCalledTimes(1);
      expect(confirmCashPayment.mock.calls[0]?.[2]).toMatchObject({
        bookingId: 'b0000000-0000-4000-8000-000000000001',
        userId: 'prov-1',
      });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: 'failed' });
      expect(errSpy).toHaveBeenCalled();

      confirmCashPayment.mockRejectedValueOnce({
        message: 'relation "payments" violates not-null constraint',
      });
      const objRes = await POST(
        new Request('http://local/api/cash-confirm', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ booking_id: 'b0000000-0000-4000-8000-000000000001' }),
        }) as any,
      );
      expect(confirmCashPayment).toHaveBeenCalledTimes(2);
      expect(objRes.status).toBe(400);
      await expect(objRes.json()).resolves.toEqual({ error: 'failed' });
    } finally {
      errSpy.mockRestore();
    }
  });
});
