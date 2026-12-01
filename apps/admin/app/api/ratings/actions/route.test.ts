import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();
const runQualityAction = vi.fn();
const setReviewHidden = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({ requireAdminPermission }));
vi.mock('../../../../lib/admin-ratings', () => ({ runQualityAction }));
vi.mock('../../../../lib/admin-moderation', () => ({ setReviewHidden }));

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

  it('preserves 403 status for plain { message } auth errors', async () => {
    requireAdminPermission.mockRejectedValueOnce({ message: 'forbidden' });
    const res = await post({
      action: 'warn',
      reviewId: 'a0000000-0000-4000-8000-000000000001',
    });
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
  });

  it('scrubs DB errors from setReviewHidden and runQualityAction while allowing safe prose on runQualityAction', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      requireAdminPermission.mockResolvedValue({ db: {}, user: { id: 'admin-1' } });
      const reviewId = 'a0000000-0000-4000-8000-000000000001';

      setReviewHidden.mockResolvedValueOnce({
        ok: false,
        error: 'permission denied for table reviews',
        status: 400,
      });
      const hideRes = await post({ action: 'hide', reviewId, note: 'spam review hidden by admin' });
      expect(hideRes.status).toBe(400);
      await expect(hideRes.json()).resolves.toEqual({ error: 'review_hide_failed' });

      runQualityAction.mockResolvedValueOnce({
        ok: false,
        error: 'column "provider_flags" does not exist',
      });
      const qaDbErr = await post({ action: 'warn', reviewId });
      expect(qaDbErr.status).toBe(400);
      await expect(qaDbErr.json()).resolves.toEqual({ error: 'quality_action_failed' });

      runQualityAction.mockResolvedValueOnce({
        ok: false,
        error: 'Review not found.',
      });
      const qaProse = await post({ action: 'warn', reviewId });
      expect(qaProse.status).toBe(404);
      await expect(qaProse.json()).resolves.toEqual({ error: 'Review not found.' });
    } finally {
      errSpy.mockRestore();
    }
  });
});
