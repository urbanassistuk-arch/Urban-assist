import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();
const runQualityAction = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({ requireAdminPermission }));
vi.mock('../../../../lib/admin-ratings', () => ({ runQualityAction }));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/ratings/actions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
  );
}

describe('admin ratings actions authorization boundary', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s before reading or mutating the review', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await post({
      action: 'warn',
      reviewId: 'a0000000-0000-4000-8000-000000000001',
    });

    expect(requireAdminPermission).toHaveBeenCalledWith('can_manage_users');
    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
    expect(runQualityAction).not.toHaveBeenCalled();
  });

  it('returns 401 (never 400) for anonymous callers even with an invalid body', async () => {
    requireAdminPermission.mockRejectedValueOnce(new Error('unauthorized'));

    const res = await post({});

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: 'unauthorized' });
    expect(runQualityAction).not.toHaveBeenCalled();
  });
});
