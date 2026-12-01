import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _clearMemoryRateLimitsForTests } from '@urban-assist/integrations/redis';

const requireAdminPermission = vi.fn();
const issueRefund = vi.fn();

vi.mock('../../../../../lib/admin-auth', async (orig) => {
  const actual = await orig<typeof import('../../../../../lib/admin-auth')>();
  return { getAuthErrorStatus: actual.getAuthErrorStatus, requireAdminPermission };
});
vi.mock('../../../../../lib/admin-refunds', () => ({ issueRefund }));

const { POST } = await import('./route');

function postRaw(id: string, body: string) {
  return POST(
    new Request(`http://local/api/payments/${id}/refund`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    }),
    { params: Promise.resolve({ id }) },
  );
}

const VALID_ID = 'd0000000-0000-4000-8000-000000000001';

describe('admin payments refund authorization, rate limit & safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _clearMemoryRateLimitsForTests();
  });

  it('returns 404 for non-uuid booking id', async () => {
    const res = await postRaw('not-a-uuid', '{}');
    expect(res.status).toBe(404);
    expect(requireAdminPermission).not.toHaveBeenCalled();
  });

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s without calling issueRefund', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await postRaw(VALID_ID, JSON.stringify({ reason: 'damaged item' }));

    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
    expect(issueRefund).not.toHaveBeenCalled();
  });

  it('returns 400 invalid_json on malformed JSON', async () => {
    requireAdminPermission.mockResolvedValueOnce({ db: {}, user: { id: 'admin-1' } });

    const res = await postRaw(VALID_ID, '{bad');

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs unexpected internal errors to refund_failed', async () => {
    requireAdminPermission.mockResolvedValueOnce({ db: {}, user: { id: 'admin-1' } });
    issueRefund.mockRejectedValueOnce(new Error('insert or update on table "refunds" violates foreign key constraint'));

    const res = await postRaw(VALID_ID, JSON.stringify({ reason: 'damaged item' }));

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: 'refund_failed' });
  });

  it('scrubs raw error strings returned via { ok: false, error }', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      requireAdminPermission.mockResolvedValueOnce({ db: {}, user: { id: 'admin-1' } });
      issueRefund.mockResolvedValueOnce({
        ok: false,
        error: 'No such payment_intent: pi_secret_123',
        status: 400,
      });

      const res = await postRaw(VALID_ID, JSON.stringify({ reason: 'damaged item' }));
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: 'refund_failed' });
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });

  it('rate-limits after 20 requests per 15 minutes', async () => {
    requireAdminPermission.mockResolvedValue({ db: {}, user: { id: 'admin-rl' } });
    issueRefund.mockResolvedValue({ ok: true });

    for (let i = 0; i < 20; i++) {
      const res = await postRaw(VALID_ID, JSON.stringify({ reason: 'damaged item' }));
      expect(res.status).toBe(200);
    }

    const limited = await postRaw(VALID_ID, JSON.stringify({ reason: 'damaged item' }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();
    await expect(limited.json()).resolves.toEqual({ error: 'too_many_requests' });
  });
});
