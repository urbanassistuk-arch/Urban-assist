import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const update = vi.fn();
let userRole: string | null = 'provider';

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: userRole ? { role: userRole } : null,
            error: null,
          }),
        }),
      }),
    }),
  })),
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
  userRole = 'provider';
  getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  update.mockReturnValue({
    eq: () => Promise.resolve({ error: null }),
  });
});

describe('POST /api/provider online', () => {
  it('returns 403 for a customer session and writes nothing', async () => {
    userRole = 'customer';

    const res = await POST(
      new Request('http://local/x', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ online: true }),
      }) as any,
    );

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(update).not.toHaveBeenCalled();
  });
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

  it('heartbeat refreshes last_seen_at only, never is_online (P3b)', async () => {
    const res = await POST(
      new Request('http://local/x', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ heartbeat: true }),
      }) as any,
    );
    expect(res.status).toBe(200);
    const patch = update.mock.calls[0][0];
    expect(Object.keys(patch)).toEqual(['last_seen_at']);
  });

  it('a status change sets both is_online and last_seen_at', async () => {
    await POST(
      new Request('http://local/x', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ online: false }),
      }) as any,
    );
    expect(update.mock.calls[0][0]).toMatchObject({ is_online: false, last_seen_at: expect.any(String) });
  });

  it('rejects anything else', async () => {
    const res = await POST(
      new Request('http://local/x', { method: 'POST', body: JSON.stringify({ heartbeat: false }) }) as any,
    );
    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });
});
