import { beforeEach, describe, expect, it, vi } from 'vitest';

const listPendingKyc = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({})),
  createServiceRole: vi.fn(() => ({})),
}));
vi.mock('@urban-assist/domain/admin', () => ({ listPendingKyc }));

const { GET } = await import('./route');

describe('GET /api/kyc error mapping', () => {
  beforeEach(() => vi.clearAllMocks());

  it('preserves 401/403 status for plain { message } auth errors and scrubs DB errors', async () => {
    listPendingKyc.mockRejectedValueOnce({ message: 'forbidden' });
    const denied = await GET();
    expect(denied.status).toBe(403);
    await expect(denied.json()).resolves.toEqual({ error: 'forbidden' });

    listPendingKyc.mockRejectedValueOnce({ message: 'unauthorized' });
    const unauth = await GET();
    expect(unauth.status).toBe(401);
    await expect(unauth.json()).resolves.toEqual({ error: 'unauthorized' });

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      listPendingKyc.mockRejectedValueOnce({ message: 'relation "provider_documents" does not exist' });
      const dbErr = await GET();
      expect(dbErr.status).toBe(400);
      await expect(dbErr.json()).resolves.toEqual({ error: 'kyc_load_failed' });
    } finally {
      errSpy.mockRestore();
    }
  });
});
