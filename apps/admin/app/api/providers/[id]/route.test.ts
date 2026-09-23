import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminRole = vi.fn();
const rpc = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({
  requireAdminRole,
}));

const { PATCH } = await import('./route');

function patch(body: unknown) {
  return PATCH(
    new Request('http://local/api/providers/a0000000-0000-4000-8000-000000000001', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id: 'a0000000-0000-4000-8000-000000000001' }) },
  );
}

describe('admin provider mutation authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminRole.mockResolvedValue({
      db: { rpc },
      user: { id: 'admin-1' },
      roles: ['super_admin'],
    });
  });

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s before invoking the provider mutation RPC', async (error, status) => {
    requireAdminRole.mockRejectedValueOnce(new Error(error));

    const res = await patch({ action: 'unblock' });

    expect(requireAdminRole).toHaveBeenCalledWith(['super_admin', 'ops_admin', 'support_agent']);
    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects a support_agent block escalation with 403', async () => {
    requireAdminRole.mockResolvedValueOnce({
      db: { rpc },
      user: { id: 'support-1' },
      roles: ['support_agent'],
    });

    const res = await patch({ action: 'block', reason: 'abuse confirmed' });

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('returns 401 (never 400) for anonymous callers even with an invalid body', async () => {
    requireAdminRole.mockRejectedValueOnce(new Error('unauthorized'));

    const res = await patch({});

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: 'unauthorized' });
    expect(rpc).not.toHaveBeenCalled();
  });
});
