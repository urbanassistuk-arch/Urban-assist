import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const rescheduleBooking = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/domain', () => ({ rescheduleBooking }));

const { POST } = await import('./route');

function post() {
  return POST(
    new Request('http://local/api/bookings/b0000000-0000-4000-8000-000000000001/reschedule', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scheduled_at: '2030-01-01T12:00:00.000Z' }),
    }) as any,
    { params: Promise.resolve({ id: 'b0000000-0000-4000-8000-000000000001' }) },
  );
}

describe('customer reschedule authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
  });

  it('returns 401 without a session and performs no reschedule write', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post();

    expect(res.status).toBe(401);
    expect(rescheduleBooking).not.toHaveBeenCalled();
  });

  it('returns 400 invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/bookings/b0000000-0000-4000-8000-000000000001/reschedule', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
      { params: Promise.resolve({ id: 'b0000000-0000-4000-8000-000000000001' }) },
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw database errors to failed_to_reschedule', async () => {
    rescheduleBooking.mockRejectedValueOnce(new Error('duplicate key value violates unique constraint'));
    const res = await post();
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'failed_to_reschedule' });
  });

  it('preserves 403 and 404 status mapping for plain { message } error objects', async () => {
    rescheduleBooking.mockRejectedValueOnce({ message: 'forbidden' });
    const denied = await post();
    expect(denied.status).toBe(403);
    await expect(denied.json()).resolves.toEqual({ error: 'forbidden' });

    rescheduleBooking.mockRejectedValueOnce({ message: 'booking_not_found' });
    const missing = await post();
    expect(missing.status).toBe(404);
    await expect(missing.json()).resolves.toEqual({ error: 'booking_not_found' });
  });
});
