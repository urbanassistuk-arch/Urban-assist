import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const getAuthenticatorAssuranceLevel = vi.fn();
const from = vi.fn();
const createServiceRole = vi.fn(() => ({ from }));

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser, mfa: { getAuthenticatorAssuranceLevel } },
  })),
  createServiceRole,
}));
vi.mock('../../../lib/admin-policy', () => ({ permissionsFromRoles: vi.fn(() => ({})) }));

const { GET } = await import('./route');

describe('admin staff authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'admin-1' } } });
    getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal2' }, error: null });
  });

  it('returns 403 for an authenticated admin without super-admin authority', async () => {
    const membershipBuilder: any = {
      select: () => membershipBuilder,
      eq: () => membershipBuilder,
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: [{ admin_roles: { code: 'support_agent' } }], error: null }).then(resolve),
    };
    from.mockReturnValue(membershipBuilder);

    const res = await GET();

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(createServiceRole).toHaveBeenCalledTimes(1);
  });

  it('returns 401 without a session and does not create a service-role client', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await GET();

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: 'unauthorized' });
    expect(createServiceRole).not.toHaveBeenCalled();
  });
});
