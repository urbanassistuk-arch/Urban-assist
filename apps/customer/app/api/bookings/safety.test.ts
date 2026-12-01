import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const createBookingFn = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: async () => ({ auth: { getUser } }),
  createServiceRole: () => ({}),
}));

vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: async () => ({ success: true }) }),
  bookingCreateRateLimit: () => ({ limit: async () => ({ success: true }) }),
}));

vi.mock('@urban-assist/domain', () => ({
  createBooking: (...args: unknown[]) => createBookingFn(...args),
}));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/bookings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
  );
}

const VALID_PAYLOAD = {
  service_sku_id: 'a0000000-0000-4000-8000-000000000001',
  scheduled_at: '2026-12-01T10:00:00Z',
  address_id: 'b0000000-0000-4000-8000-000000000001',
  payment_method: 'card',
};

describe('POST /api/bookings malformed JSON & error scrubbing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'cust-1' } } });
  });

  it('400s with invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/bookings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw database errors from createBooking', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      createBookingFn.mockRejectedValueOnce(new Error('column "internal_fee_bps" does not exist'));
      const res = await post(VALID_PAYLOAD);
      expect(createBookingFn).toHaveBeenCalledTimes(1);
      expect(createBookingFn.mock.calls[0]?.[2]).toMatchObject({
        customerId: 'cust-1',
        serviceSkuId: VALID_PAYLOAD.service_sku_id,
        addressId: VALID_PAYLOAD.address_id,
        scheduledAt: VALID_PAYLOAD.scheduled_at,
        paymentMethod: 'card',
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body).toEqual({
        error: 'booking_failed',
        code: 'booking_failed',
        message: 'We could not create your booking. Please try again.',
      });
      expect(JSON.stringify(body)).not.toContain('internal_fee_bps');
    } finally {
      errSpy.mockRestore();
    }
  });

  it('preserves 403/404/409 status mapping for plain { message } error objects', async () => {
    createBookingFn.mockRejectedValueOnce({ message: 'account_suspended' });
    const suspendedRes = await post(VALID_PAYLOAD);
    expect(suspendedRes.status).toBe(403);
    await expect(suspendedRes.json()).resolves.toMatchObject({
      error: 'account_suspended',
      code: 'account_suspended',
    });

    createBookingFn.mockRejectedValueOnce({ message: 'service_not_found' });
    const notFoundRes = await post(VALID_PAYLOAD);
    expect(notFoundRes.status).toBe(404);
    await expect(notFoundRes.json()).resolves.toMatchObject({
      error: 'service_not_found',
      code: 'service_not_found',
    });

    createBookingFn.mockRejectedValueOnce({
      message: 'You already have an active booking for this service at that time.',
    });
    const dupRes = await post(VALID_PAYLOAD);
    expect(dupRes.status).toBe(409);
    await expect(dupRes.json()).resolves.toMatchObject({
      error: 'duplicate_booking',
      code: 'duplicate_booking',
    });

    createBookingFn.mockRejectedValueOnce({ message: 'column "internal_fee_bps" does not exist' });
    const dbObjRes = await post(VALID_PAYLOAD);
    expect(dbObjRes.status).toBe(400);
    await expect(dbObjRes.json()).resolves.toEqual({
      error: 'booking_failed',
      code: 'booking_failed',
      message: 'We could not create your booking. Please try again.',
    });

    createBookingFn.mockRejectedValueOnce({ message: 'Please choose an afternoon slot.' });
    const proseObjRes = await post(VALID_PAYLOAD);
    expect(proseObjRes.status).toBe(400);
    await expect(proseObjRes.json()).resolves.toEqual({
      error: 'booking_failed',
      code: 'booking_failed',
      message: 'Please choose an afternoon slot.',
    });
  });
});
