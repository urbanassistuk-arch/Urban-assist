import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const cancelBooking = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: async () => ({ auth: { getUser } }),
  createServiceRole: () => ({}),
}));

vi.mock('@urban-assist/domain', () => ({
  cancelBooking: (...args: unknown[]) => cancelBooking(...args),
}));

vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: async () => ({ success: true }) }),
}));

const { POST } = await import('./route');
const BOOKING_ID = 'b0000000-0000-4000-8000-000000000001';

describe('POST /api/bookings/[id]/cancel JSON & error safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'cust-1' } } });
  });

  it('400s with invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request(`http://local/api/bookings/${BOOKING_ID}/cancel`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
      { params: Promise.resolve({ id: BOOKING_ID }) },
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw database errors from cancelBooking', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      cancelBooking.mockRejectedValueOnce(new Error('column "cancellation_secret" does not exist'));
      const res = await POST(
        new Request(`http://local/api/bookings/${BOOKING_ID}/cancel`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ reason: 'changed plans' }),
        }) as any,
        { params: Promise.resolve({ id: BOOKING_ID }) },
      );
      expect(cancelBooking).toHaveBeenCalledTimes(1);
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: 'failed_to_cancel' });
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });

  it('preserves 403 and 404 status mapping for plain { message } error objects', async () => {
    cancelBooking.mockRejectedValueOnce({ message: 'forbidden' });
    const forbiddenRes = await POST(
      new Request(`http://local/api/bookings/${BOOKING_ID}/cancel`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      }) as any,
      { params: Promise.resolve({ id: BOOKING_ID }) },
    );
    expect(forbiddenRes.status).toBe(403);
    await expect(forbiddenRes.json()).resolves.toEqual({ error: 'forbidden' });

    cancelBooking.mockRejectedValueOnce({ message: 'booking_not_found' });
    const notFoundRes = await POST(
      new Request(`http://local/api/bookings/${BOOKING_ID}/cancel`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      }) as any,
      { params: Promise.resolve({ id: BOOKING_ID }) },
    );
    expect(notFoundRes.status).toBe(404);
    await expect(notFoundRes.json()).resolves.toEqual({ error: 'booking_not_found' });
  });
});
