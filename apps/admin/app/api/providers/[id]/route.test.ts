import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();
const rpc = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({
  requireAdminPermission,
  requireAdminRole: vi.fn(),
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
    requireAdminPermission.mockResolvedValue({
      db: { rpc },
      user: { id: 'admin-1' },
    });
  });

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s before invoking the provider mutation RPC', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await patch({ action: 'unblock' });

    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
    expect(rpc).not.toHaveBeenCalled();
  });
});
