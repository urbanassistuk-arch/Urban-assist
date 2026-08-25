import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const cancelBooking = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/domain', () => ({ cancelBooking }));

const { POST } = await import('./route');

function post() {
  return POST(
    new Request('http://local/api/bookings/booking-1/cancel', { method: 'POST' }) as any,
    { params: Promise.resolve({ id: 'booking-1' }) },
  );
}

describe('customer cancellation authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
  });

  it('returns 401 without a session and performs no cancellation write', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post();

    expect(res.status).toBe(401);
    expect(cancelBooking).not.toHaveBeenCalled();
  });

  it('maps a domain ownership rejection to 403', async () => {
    cancelBooking.mockRejectedValueOnce(new Error('forbidden'));

    const res = await post();

    expect(res.status).toBe(403);
    expect(cancelBooking).toHaveBeenCalledWith(undefined, {
      bookingId: 'booking-1',
      userId: 'customer-1',
      reason: null,
    });
  });
});
