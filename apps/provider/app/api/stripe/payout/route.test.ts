import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const releaseProviderEarnings = vi.fn();
const limitPayout = vi.fn();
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
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/integrations/stripe', () => ({ releaseProviderEarnings }));
vi.mock('@urban-assist/integrations/redis', () => ({
  payoutRateLimit: () => ({ limit: limitPayout }),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));

const { POST } = await import('./route');

function post() {
  return POST(new Request('http://local/api/stripe/payout', { method: 'POST' }) as any);
}

describe('provider payout authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRole = 'provider';
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
    limitPayout.mockResolvedValue({ success: true, reset: Date.now() + 3600_000 });
  });

  it('returns 403 for a customer session and does not release earnings', async () => {
    userRole = 'customer';

    const res = await post();

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(releaseProviderEarnings).not.toHaveBeenCalled();
  });

  it('returns 400 on malformed JSON body', async () => {
    const res = await POST(
      new Request('http://local/api/stripe/payout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
    expect(releaseProviderEarnings).not.toHaveBeenCalled();
  });

  it('returns 401 without a session and does not release earnings', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post();

    expect(res.status).toBe(401);
    expect(releaseProviderEarnings).not.toHaveBeenCalled();
  });

  it('returns 429 with Retry-After when payout quota is exceeded', async () => {
    limitPayout.mockResolvedValueOnce({ success: false, reset: Date.now() + 1800_000 });

    const res = await post();

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(releaseProviderEarnings).not.toHaveBeenCalled();
  });
});
