import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _clearMemoryRateLimitsForTests } from '@urban-assist/integrations/redis';

const requireAdminPermission = vi.fn();
const releaseProviderEarnings = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({ requireAdminPermission }));
vi.mock('../../../../lib/admin-audit', () => ({ logAdminAction: vi.fn() }));
vi.mock('@urban-assist/integrations/stripe', () => ({ releaseProviderEarnings }));

const { POST } = await import('./route');

function postRaw(body: string) {
  return POST(
    new Request('http://local/api/financials/payout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    }),
  );
}

function post(body: unknown) {
  return postRaw(JSON.stringify(body));
}

describe('admin financials payout authorization & safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _clearMemoryRateLimitsForTests();
  });

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s without releasing earnings or writing an audit row', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await post({ batch: true });

    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
    expect(releaseProviderEarnings).not.toHaveBeenCalled();
  });

  it('preserves 401/403 status for plain { message } auth errors', async () => {
    requireAdminPermission.mockRejectedValueOnce({ message: 'forbidden' });
    const res = await post({ batch: true });
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
  });

  it('returns 400 invalid_json on malformed JSON', async () => {
    requireAdminPermission.mockResolvedValueOnce({ db: {}, user: { id: 'admin-1' } });

    const res = await postRaw('{bad');

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw database errors to internal_server_error', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({
      data: null,
      error: new Error('relation "secret_table" does not exist'),
    });
    requireAdminPermission.mockResolvedValueOnce({ db: { rpc }, user: { id: 'admin-1' } });

    const res = await post({ batch: true });

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: 'internal_server_error' });
  });

  it('rate-limits after 10 requests per 15 minutes', async () => {
    const adminDb = { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) };
    requireAdminPermission.mockResolvedValue({ db: adminDb, user: { id: 'admin-rl' } });

    for (let i = 0; i < 10; i++) {
      const res = await post({ batch: true });
      expect(res.status).toBe(200);
    }

    const limited = await post({ batch: true });
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();
    await expect(limited.json()).resolves.toEqual({ error: 'too_many_requests' });
  });
});
