import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const computeNetServicePrice = vi.fn();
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
  createServiceRole: vi.fn(() => ({})),
}));
vi.mock('@urban-assist/domain', () => ({ computeNetServicePrice }));
vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: vi.fn(async () => ({ success: true })) }),
}));

const { POST } = await import('./route');

const VALID = {
  service_sku_id: 'd1000000-0000-4000-8000-000000000001',
  address_id: 'c1000000-0000-4000-8000-000000000001',
  scheduled_at: '2030-01-01T12:00:00.000Z',
};

function post(body: unknown, raw?: string) {
  return POST(
    new Request('http://local/api/quote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: raw ?? JSON.stringify(body),
    }),
  );
}

describe('POST /api/quote', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRole = 'customer';
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
    computeNetServicePrice.mockResolvedValue({ basePence: 5000, netPence: 5000 });
  });

  it('returns 403 for a provider session', async () => {
    userRole = 'provider';
    const res = await post(VALID);
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(computeNetServicePrice).not.toHaveBeenCalled();
  });

  it('returns 400 on malformed JSON', async () => {
    const res = await post(null, '{bad');
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('never leaks raw DB error text', async () => {
    computeNetServicePrice.mockRejectedValueOnce(new Error('column "foo" of relation "services" does not exist'));
    const res = await post(VALID);
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'quote_failed' });
  });
});
