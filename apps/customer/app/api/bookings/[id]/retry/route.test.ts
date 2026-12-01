import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const retryMatching = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/domain', () => ({ retryMatching }));

const { POST } = await import('./route');

function post(id: string) {
  return POST(new Request('http://local/api/bookings/x/retry', { method: 'POST' }) as any, {
    params: Promise.resolve({ id }),
  });
}

describe('customer booking retry boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
    retryMatching.mockResolvedValue(undefined);
  });

  it('returns 401 without a session and never re-runs matching', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post('b0000000-0000-4000-8000-000000000001');

    expect(res.status).toBe(401);
    expect(retryMatching).not.toHaveBeenCalled();
  });

  it('re-runs matching scoped to the session user and the path booking id', async () => {
    const res = await post('b0000000-0000-4000-8000-000000000009');

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(retryMatching).toHaveBeenCalledTimes(1);
    expect(retryMatching.mock.calls[0]?.[2]).toEqual({
      bookingId: 'b0000000-0000-4000-8000-000000000009',
      userId: 'customer-1',
    });
  });

  it('maps a domain rejection to a 400 carrying the reason', async () => {
    retryMatching.mockRejectedValueOnce(new Error('booking_not_found'));

    const res = await post('b0000000-0000-4000-8000-000000000009');

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'booking_not_found' });
  });

  it('scrubs raw database errors to failed_to_retry', async () => {
    retryMatching.mockRejectedValueOnce(new Error('column "x" of relation "bookings" does not exist'));

    const res = await post('b0000000-0000-4000-8000-000000000009');

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'failed_to_retry' });
  });
});
