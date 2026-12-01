import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const limit = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: async () => ({
    auth: { getUser },
    from: () => ({ insert: async () => ({ error: null }) }),
  }),
}));

vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit }),
}));

const { POST } = await import('./route');

describe('POST /api/report', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'cust-1' } } });
    limit.mockResolvedValue({ success: true });
  });

  it('401s without a session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    const res = await POST(
      new Request('http://local/api/report', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      }) as any,
    );
    expect(res.status).toBe(401);
  });

  it('400s with invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/report', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });
});
