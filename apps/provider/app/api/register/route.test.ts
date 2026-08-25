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

let candidate: { id: string; role: string } | null = null;

const { POST } = await import('./route');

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

  it('returns 401 without a session and writes nothing', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post(validBody());

    expect(res.status).toBe(401);
    expect(update).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('never grants the provider role — a customer session gets wrong_app with zero writes', async () => {
    candidate = { id: 'customer-1', role: 'customer' };

    const res = await post(validBody());

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'wrong_app' });
    expect(update).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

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

  it('completes onboarding: profile update + sensitive details + location seed', async () => {
    const res = await post(validBody());

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ registration_completed: true }));
    // Sensitive details and location are separate service-role upserts.
    expect(upsert).toHaveBeenCalledTimes(2);
  });
});
