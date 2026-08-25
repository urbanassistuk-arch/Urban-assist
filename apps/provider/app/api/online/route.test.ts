import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const update = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({
    from: () => ({
      update,
      select: undefined,
    }),
  })),
}));

const { POST } = await import('./route');

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  update.mockReturnValue({
    eq: () => Promise.resolve({ error: null }),
  });
});

describe('POST /api/provider online', () => {
  it('returns 401 without a session and writes nothing', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await POST(
      new Request('http://local/x', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ online: true }),
      }) as any,
    );

    expect(res.status).toBe(401);
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses a non-boolean availability flag', async () => {
    const res = await POST(
      new Request('http://local/x', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ online: 'yes' }),
      }) as any,
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_online_status' });
    expect(update).not.toHaveBeenCalled();
  });

  it('writes the flag pinned to the session user via the service-role client', async () => {
    const res = await POST(
      new Request('http://local/x', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ online: false }),
      }) as any,
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, online: false });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ is_online: false }),
    );
  });
});
