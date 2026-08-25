import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const confirmCashPayment = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/domain', () => ({ confirmCashPayment }));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/cash-confirm', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
  );
}

describe('customer cash confirmation boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
    confirmCashPayment.mockResolvedValue(undefined);
  });

  it('returns 401 without a session and performs no payment mutation', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post({ booking_id: 'b0000000-0000-4000-8000-000000000001' });

    expect(res.status).toBe(401);
    expect(confirmCashPayment).not.toHaveBeenCalled();
  });

  it('rejects a malformed body before touching the payment path', async () => {
    const res = await post({ booking_id: 'not-a-uuid' });

    expect(res.status).toBe(400);
    expect(confirmCashPayment).not.toHaveBeenCalled();
  });

  it('confirms only as the session user — caller identity comes from the session, never the body', async () => {
    const res = await post({ booking_id: 'b0000000-0000-4000-8000-000000000009' });

    expect(res.status).toBe(200);
    expect(confirmCashPayment).toHaveBeenCalledTimes(1);
    expect(confirmCashPayment.mock.calls[0]?.[2]).toEqual({
      bookingId: 'b0000000-0000-4000-8000-000000000009',
      userId: 'customer-1',
    });
  });

  it('surfaces a domain rejection as 400 without masking it as success', async () => {
    confirmCashPayment.mockRejectedValueOnce(new Error('forbidden'));

    const res = await post({ booking_id: 'b0000000-0000-4000-8000-000000000009' });

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
  });
});
