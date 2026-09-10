import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const cancelBooking = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/domain', () => ({ cancelBooking }));

const { POST } = await import('./route');

const BOOKING_ID = 'b0000000-0000-4000-8000-000000000001';

function post(id: string = BOOKING_ID) {
  return POST(
    new Request(`http://local/api/bookings/${id}/cancel`, { method: 'POST' }) as any,
    { params: Promise.resolve({ id }) },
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
      bookingId: BOOKING_ID,
      userId: 'customer-1',
      reason: null,
    });
  });

  it('returns 404 for a malformed booking id without touching the domain', async () => {
    const res = await post('not-a-uuid');

    expect(res.status).toBe(404);
    expect(cancelBooking).not.toHaveBeenCalled();
  });
});
