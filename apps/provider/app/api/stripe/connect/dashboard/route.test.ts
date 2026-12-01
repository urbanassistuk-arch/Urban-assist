import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const getUser = vi.fn();
const createDashboardLoginLink = vi.fn();
const createPayoutOnboardingLink = vi.fn();
const limitConnect = vi.fn();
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
  createServiceRole: vi.fn(() => ({})),
}));
vi.mock('@urban-assist/integrations/stripe', () => ({
  createDashboardLoginLink,
  createPayoutOnboardingLink,
}));
vi.mock('@urban-assist/integrations/redis', () => ({
  stripeConnectRateLimit: () => ({ limit: limitConnect }),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));

const { POST } = await import('./route');

function post() {
  return POST(new NextRequest('http://local/api/stripe/connect/dashboard', { method: 'POST' }));
}

describe('POST /api/stripe/connect/dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRole = 'provider';
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
    limitConnect.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    createDashboardLoginLink.mockResolvedValue({ url: 'https://connect.stripe.com/express' });
  });

  it('returns 403 for a customer session', async () => {
    userRole = 'customer';

    const res = await post();

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(createDashboardLoginLink).not.toHaveBeenCalled();
  });

  it('returns 429 with Retry-After when Connect limit is exceeded', async () => {
    limitConnect.mockResolvedValueOnce({ success: false, reset: Date.now() + 90_000 });

    const res = await post();

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(createDashboardLoginLink).not.toHaveBeenCalled();
    expect(createPayoutOnboardingLink).not.toHaveBeenCalled();
  });
});
