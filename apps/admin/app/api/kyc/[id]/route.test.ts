import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();
const rpc = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({ requireAdminPermission }));
vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(),
}));
vi.mock('@urban-assist/domain', () => ({ getProviderKyc: vi.fn() }));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/kyc/a0000000-0000-4000-8000-000000000001', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id: 'a0000000-0000-4000-8000-000000000001' }) },
  );
}

describe('admin KYC mutation authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminPermission.mockResolvedValue({
      db: { rpc },
      user: { id: 'admin-1' },
    });
  });

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 403],
    ['forbidden', 403],
  ])('returns %s before calling the vetting RPC', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await post({ action: 'approve' });

    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
    expect(rpc).not.toHaveBeenCalled();
  });
});
