import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: async () => ({
    auth: { getUser },
    from: () => ({ upsert: async () => ({ error: null }) }),
  }),
}));

const { POST } = await import('./route');

describe('POST /api/fcm-token (customer)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'cust-1' } } });
  });

  it('401s without a session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    const res = await POST(
      new Request('http://local/api/fcm-token', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      }) as any,
    );
    expect(res.status).toBe(401);
  });

  it('400s with invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/fcm-token', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });
});
