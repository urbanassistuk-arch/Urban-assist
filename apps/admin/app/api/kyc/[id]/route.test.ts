import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();
const getProviderKyc = vi.fn();
const rpc = vi.fn();

vi.mock('../../../../lib/admin-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../lib/admin-auth')>();
  return { ...actual, requireAdminPermission };
});
vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(),
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/domain/admin', () => ({ getProviderKyc }));

const { GET, POST } = await import('./route');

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
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s before calling the vetting RPC', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await post({ action: 'approve' });

    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('returns 401 (never 400) for anonymous callers even with an invalid body', async () => {
    requireAdminPermission.mockRejectedValueOnce(new Error('unauthorized'));

    const res = await post({});

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: 'unauthorized' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('approves through the RPC and returns the new vetting status', async () => {
    rpc.mockResolvedValueOnce({ data: 'approved', error: null });

    const res = await post({ action: 'approve' });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, vettingStatus: 'approved' });
    expect(rpc).toHaveBeenCalledWith(
      'admin_set_provider_vetting',
      expect.objectContaining({
        p_provider_id: 'a0000000-0000-4000-8000-000000000001',
        p_action: 'approve',
        p_actor_user_id: 'admin-1',
      }),
    );
  });

  it('surfaces the DBS guard instead of reporting a successful approval', async () => {
    // The guard lives in SQL precisely so no caller can skip it; this proves the
    // route propagates the refusal rather than swallowing it into an ok:true.
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'dbs_missing_or_expired' } });

    const res = await post({ action: 'approve' });

    expect(res.status).not.toBe(200);
    await expect(res.json()).resolves.toEqual({ error: 'dbs_missing_or_expired' });
  });

  it('preserves 401/403 status on GET for plain { message } auth errors', async () => {
    getProviderKyc.mockRejectedValueOnce({ message: 'forbidden' });
    const denied = await GET(
      new Request('http://local/api/kyc/a0000000-0000-4000-8000-000000000001') as any,
      { params: Promise.resolve({ id: 'a0000000-0000-4000-8000-000000000001' }) },
    );
    expect(denied.status).toBe(403);
    await expect(denied.json()).resolves.toEqual({ error: 'forbidden' });

    getProviderKyc.mockRejectedValueOnce({ message: 'mfa_required' });
    const mfa = await GET(
      new Request('http://local/api/kyc/a0000000-0000-4000-8000-000000000001') as any,
      { params: Promise.resolve({ id: 'a0000000-0000-4000-8000-000000000001' }) },
    );
    expect(mfa.status).toBe(401);
    await expect(mfa.json()).resolves.toEqual({ error: 'mfa_required' });
  });
});
