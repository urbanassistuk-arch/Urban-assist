import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const update = vi.fn();
let userRole: string | null = 'customer';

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
      update: (...args: unknown[]) => {
        update(...args);
        return { eq: async () => ({ error: null }) };
      },
    }),
  })),
}));

const { POST } = await import('./route');

function post(body: unknown, raw?: string) {
  return POST(
    new Request('http://local/api/account/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: raw ?? JSON.stringify(body),
    }),
  );
}

describe('POST /api/account/email', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRole = 'customer';
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
  });

  it('returns 403 for a provider session and performs no update', async () => {
    userRole = 'provider';
    const res = await post({ email: 'a@example.com' });
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(update).not.toHaveBeenCalled();
  });

  it('returns 400 on malformed JSON', async () => {
    const res = await post(null, '{bad');
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
    expect(update).not.toHaveBeenCalled();
  });

  it('updates email for a customer session', async () => {
    const res = await post({ email: 'customer@example.com' });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ email: 'customer@example.com' });
    expect(update).toHaveBeenCalledWith({ email: 'customer@example.com' });
  });
});
