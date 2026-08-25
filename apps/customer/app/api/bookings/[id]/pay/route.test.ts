import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const from = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({ from })),
}));
vi.mock('@urban-assist/integrations/stripe', () => ({
  createBookingIntent: vi.fn(),
  stripe: vi.fn(),
  stripeConfigured: vi.fn(),
}));

const { POST } = await import('./route');

function post() {
  return POST(new Request('http://local/api/bookings/booking-1/pay', { method: 'POST' }), {
    params: Promise.resolve({ id: 'booking-1' }),
  });
}

describe('customer booking payment authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
  });

  it('returns 401 without a session and performs no payment read/write', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post();

    expect(res.status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });
});
