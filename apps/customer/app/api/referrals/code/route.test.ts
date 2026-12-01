import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const getOrCreateReferralCode = vi.fn();
let userRole: string | null = 'customer';

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: userRole ? { role: userRole } : null,
            error: null,
          }),
        }),
      }),
    }),
  })),
}));
vi.mock('../../../../lib/referrals', () => ({ getOrCreateReferralCode }));

const { POST } = await import('./route');

describe('POST /api/referrals/code', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRole = 'customer';
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
    getOrCreateReferralCode.mockResolvedValue('URBAN-ABC12');
  });

  it('returns 401 when signed out', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    const res = await POST();
    expect(res.status).toBe(401);
    expect(getOrCreateReferralCode).not.toHaveBeenCalled();
  });

  it('returns 403 for a provider session', async () => {
    userRole = 'provider';
    const res = await POST();
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(getOrCreateReferralCode).not.toHaveBeenCalled();
  });

  it('returns the referral code for a customer session', async () => {
    const res = await POST();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ code: 'URBAN-ABC12' });
  });
});
