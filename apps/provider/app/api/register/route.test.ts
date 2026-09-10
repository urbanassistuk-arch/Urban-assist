import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const lookupPostcode = vi.fn();
const update = vi.fn();
const upsert = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({
    from: (table: string) =>
      table === 'profiles'
        ? {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: candidate,
                    error: null,
                  }),
              }),
            }),
            update: (...args: unknown[]) => {
              update(...args);
              return profileUpdateChain;
            },
          }
        : { upsert },
  })),
}));
vi.mock('@urban-assist/integrations/postcode', () => ({ lookupPostcode }));
vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: vi.fn(() => ({ limit: vi.fn(async () => ({ success: true })) })),
}));

let candidate: { id: string; role: string } | null = null;

const { POST } = await import('./route');
const { writeRateLimit } = await import('@urban-assist/integrations/redis');

const profileUpdateChain = {
  eq: () => ({
    eq: () => ({
      select: () => ({
        maybeSingle: () =>
          Promise.resolve({ data: { id: 'provider-1' }, error: null }),
      }),
    }),
  }),
};

function validBody() {
  return {
    full_name: 'Test Provider',
    email: 'p@example.com',
    date_of_birth: new Date(Date.now() - 30 * 365 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    business_name: 'Test Ltd',
    nino: 'AA123456C',
    years_experience: 5,
    bio: 'hello',
    postcode: 'SW1A 1AA',
    travel_radius_miles: 10,
    bank_account_holder_name: 'T Provider',
    bank_sort_code: '123456',
    bank_account_number: '12345678',
  };
}

function post(body: unknown) {
  return POST(
    new Request('http://local/api/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
  );
}

describe('POST /api/provider register', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
    candidate = { id: 'provider-1', role: 'provider' };
    lookupPostcode.mockResolvedValue({ lat: 51.5, lng: -0.12 });
    upsert.mockResolvedValue({ error: null });
  });

  // 401, wrong_app across all non-provider roles, and the happy-path assertion
  // that the payload carries no `role` live in lib/provider-register-guard.test.ts
  // with stronger coverage (it.each over customer/admin/undefined). This file owns
  // the zod validation branches only.
  it('refuses an under-18 applicant before any write', async () => {
    const body = validBody();
    body.date_of_birth = new Date(Date.now() - 16 * 365 * 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 10);

    const res = await post(body);

    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects a malformed NINO before any write', async () => {
    const res = await post({ ...validBody(), nino: '12345' });

    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects an unrecognised postcode before any write', async () => {
    lookupPostcode.mockResolvedValueOnce(null);

    const res = await post(validBody());

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      error: 'Postcode not recognised — check and try again.',
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('returns 429 without touching the db when the register budget is spent', async () => {
    vi.mocked(writeRateLimit).mockReturnValueOnce({
      limit: vi.fn(async () => ({ success: false, reset: Date.now() + 60_000 })),
    } as any);

    const res = await post(validBody());

    expect(res.status).toBe(429);
    await expect(res.json()).resolves.toEqual({ error: 'too_many_requests' });
    expect(update).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

});
