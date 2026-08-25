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

describe('provider cash confirmation authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  });

  it('returns 401 without a session and performs no payment mutation', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post({ booking_id: 'b0000000-0000-4000-8000-000000000001' });

    expect(res.status).toBe(401);
    expect(confirmCashPayment).not.toHaveBeenCalled();
  });
});
