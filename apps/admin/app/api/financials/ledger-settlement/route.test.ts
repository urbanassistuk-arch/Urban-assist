import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _clearMemoryRateLimitsForTests } from '@urban-assist/integrations/redis';

const requireAdminPermission = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({ requireAdminPermission }));
vi.mock('../../../../lib/admin-audit', () => ({ logAdminAction: vi.fn() }));

const { POST } = await import('./route');

function postRaw(body: string) {
  return POST(
    new Request('http://local/api/financials/ledger-settlement', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    }),
  );
}

const PROVIDER_ID = 'd0000000-0000-4000-8000-000000000001';

describe('admin financials ledger-settlement authorization, rate limit & safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _clearMemoryRateLimitsForTests();
  });

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s on auth failure', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await postRaw(JSON.stringify({ providerId: PROVIDER_ID, amountPence: 500, note: 'Bank transfer' }));

    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
  });

  it('preserves 401/403 status for plain { message } auth errors', async () => {
    requireAdminPermission.mockRejectedValueOnce({ message: 'forbidden' });
    const res = await postRaw(JSON.stringify({ providerId: PROVIDER_ID, amountPence: 500, note: 'Bank transfer' }));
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
      error: new Error('permission denied for table provider_ledger'),
    });
    requireAdminPermission.mockResolvedValueOnce({ db: { rpc }, user: { id: 'admin-1' } });

    const res = await postRaw(JSON.stringify({ providerId: PROVIDER_ID, amountPence: 500, note: 'Bank transfer' }));

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: 'internal_server_error' });
  });

  it('rate-limits after 20 requests per 15 minutes', async () => {
    const db = {
      rpc: vi.fn().mockResolvedValue({ data: [{ owed_pence: 5000 }], error: null }),
      from: vi.fn(() => ({ insert: vi.fn().mockResolvedValue({ error: null }) })),
    };
    requireAdminPermission.mockResolvedValue({ db, user: { id: 'admin-rl' } });

    for (let i = 0; i < 20; i++) {
      const res = await postRaw(JSON.stringify({ providerId: PROVIDER_ID, amountPence: 100, note: 'Bank transfer' }));
      expect(res.status).toBe(200);
    }

    const limited = await postRaw(JSON.stringify({ providerId: PROVIDER_ID, amountPence: 100, note: 'Bank transfer' }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();
    await expect(limited.json()).resolves.toEqual({ error: 'too_many_requests' });
  });
});
