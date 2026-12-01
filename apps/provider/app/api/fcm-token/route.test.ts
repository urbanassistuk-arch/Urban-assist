import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const registerToken = vi.fn();
const deleteEq = vi.fn();
const deleteBuilder = {
  eq: deleteEq,
  then: (resolve: (v: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve),
};
deleteEq.mockImplementation(() => deleteBuilder);

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser },
    from: () => ({ delete: () => deleteBuilder }),
  })),
}));
vi.mock('@urban-assist/integrations/firebase', () => ({ registerToken }));
vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: async () => ({ success: true }) }),
}));

const { POST, DELETE } = await import('./route');

describe('provider /api/fcm-token JSON & null safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deleteEq.mockImplementation(() => deleteBuilder);
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  });

  it('POST returns 400 invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/fcm-token', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
    expect(registerToken).not.toHaveBeenCalled();
  });

  it('POST returns 400 invalid_fcm_token on JSON null', async () => {
    const res = await POST(
      new Request('http://local/api/fcm-token', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: 'null',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_fcm_token' });
    expect(registerToken).not.toHaveBeenCalled();
  });

  it('DELETE returns 400 invalid_json on malformed JSON', async () => {
    const res = await DELETE(
      new Request('http://local/api/fcm-token', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('DELETE returns 400 invalid_fcm_token on JSON null instead of throwing 500', async () => {
    const res = await DELETE(
      new Request('http://local/api/fcm-token', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: 'null',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_fcm_token' });
  });

  it('DELETE allows an empty body (revokes all tokens for account)', async () => {
    const res = await DELETE(new Request('http://local/api/fcm-token', { method: 'DELETE' }) as any);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(deleteEq).toHaveBeenCalledWith('profile_id', 'provider-1');
  });
});
