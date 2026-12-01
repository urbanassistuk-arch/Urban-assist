import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const createFirebaseCustomToken = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
}));
vi.mock('@urban-assist/integrations/firebase', () => ({ createFirebaseCustomToken }));

const { POST } = await import('./route');

describe('customer POST /api/firebase/token safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'cust-1' } } });
  });

  it('returns 401 without session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    const res = await POST();
    expect(res.status).toBe(401);
  });

  it('scrubs unexpected Firebase SDK error details to firebase_token_failed', async () => {
    createFirebaseCustomToken.mockRejectedValueOnce(new Error('Credential failed at projects/secret-id/serviceAccounts'));
    const res = await POST();
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({ error: 'firebase_token_failed' });
  });
});
