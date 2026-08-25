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
    new Request('http://local/api/bookings/booking-1/reschedule', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scheduled_at: '2030-01-01T12:00:00.000Z' }),
    }) as any,
    { params: Promise.resolve({ id: 'booking-1' }) },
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
});
