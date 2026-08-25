import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const releaseProviderEarnings = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/integrations/stripe', () => ({ releaseProviderEarnings }));

const { POST } = await import('./route');

function post() {
  return POST(new Request('http://local/api/stripe/payout', { method: 'POST' }) as any);
}

describe('provider payout authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  });

  it('returns 401 without a session and does not release earnings', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post();

    expect(res.status).toBe(401);
    expect(releaseProviderEarnings).not.toHaveBeenCalled();
  });
});
