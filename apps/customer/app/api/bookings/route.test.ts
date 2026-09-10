import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const createBooking = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/domain', () => ({ createBooking }));
vi.mock('@urban-assist/integrations/redis', () => ({
  bookingCreateRateLimit: vi.fn(() => ({ limit: vi.fn(async () => ({ success: true })) })),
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

const VALID = {
  provider_service_id: 'd1000000-0000-4000-8000-000000000001',
  address_id: 'c1000000-0000-4000-8000-000000000001',
  scheduled_at: '2030-01-01T12:00:00.000Z',
  payment_method: 'cash',
};

describe('customer booking authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
  });

  it('returns 401 without a session and performs no booking write', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post(VALID);

    expect(res.status).toBe(401);
    expect(createBooking).not.toHaveBeenCalled();
  });

  it('rejects an invalid booking payload before calling the booking service', async () => {
    const res = await post({ ...VALID, address_id: 'not-a-uuid' });

    expect(res.status).toBe(400);
    expect(createBooking).not.toHaveBeenCalled();
  });
});
