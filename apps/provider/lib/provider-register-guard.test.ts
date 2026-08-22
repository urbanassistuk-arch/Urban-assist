import { describe, expect, it, vi, beforeEach } from 'vitest';

const authGetUser = vi.fn();
let candidateRole: string | null | undefined = 'provider';
let candidateExists = true;
let candidateLookupFailed = false;
let profileUpdateFailed = false;

const profilesSelect = vi.fn();
const profilesUpdate = vi.fn();
const sensitiveUpsert = vi.fn();
const locationUpsert = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: async () => ({ auth: { getUser: authGetUser } }),
  createServiceRole: () => ({
    from: (table: string) => {
      if (table !== 'profiles') {
        return {
          upsert:
            table === 'provider_sensitive_details'
              ? sensitiveUpsert
              : locationUpsert,
        };
      }
      let updateCalled = false;
      const builder: any = {};
      builder.select = (...args: unknown[]) => {
        if (!updateCalled) profilesSelect(...args);
        return builder;
      };
      builder.update = (...args: unknown[]) => {
        updateCalled = true;
        profilesUpdate(...args);
        return builder;
      };
      builder.eq = () => builder;
      builder.maybeSingle = async () => {
          if (!updateCalled) {
          if (candidateLookupFailed) {
            return { data: null, error: { message: 'db down' } };
          }
          return {
            data: candidateExists ? { role: candidateRole } : null,
            error: null,
          };
        }
        return profileUpdateFailed
          ? { data: null, error: { message: 'db down' } }
          : { data: { id: 'user-1' }, error: null };
      };
      return builder;
    },
  }),
}));

vi.mock('@urban-assist/integrations/postcode', () => ({
  lookupPostcode: vi.fn(async () => ({ lat: 51.5, lng: -0.12 })),
}));

const { POST } = await import('../app/api/register/route');

const VALID_BODY = {
  full_name: 'Test Provider',
  email: 'provider@example.com',
  date_of_birth: '1990-01-01',
  business_name: 'Test Plumbing',
  nino: 'AB123456C',
  years_experience: 5,
  bio: 'regression test',
  postcode: 'SW1A1AA',
  travel_radius_miles: 10,
  bank_account_holder_name: 'Test Provider',
  bank_sort_code: '123456',
  bank_account_number: '12345678',
};

function post(body: unknown = VALID_BODY) {
  return POST(
    new Request('http://local/api/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
  );
}

describe('provider /api/register role eligibility gate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    candidateRole = 'provider';
    candidateExists = true;
    candidateLookupFailed = false;
    profileUpdateFailed = false;
    authGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    sensitiveUpsert.mockResolvedValue({ error: null });
    locationUpsert.mockResolvedValue({ error: null });
  });

  it('rejects unauthenticated callers', async () => {
    authGetUser.mockResolvedValue({ data: { user: null } });
    const res = await post();
    expect(res.status).toBe(401);
    expect(profilesUpdate).not.toHaveBeenCalled();
  });

  it.each(['customer', 'admin', undefined])(
    'returns wrong_app for a %j session and performs no writes',
    async (role) => {
      candidateRole = role as string | null | undefined;
      const res = await post();
      expect(res.status).toBe(403);
      await expect(res.json()).resolves.toEqual({ error: 'wrong_app' });
      expect(profilesUpdate).not.toHaveBeenCalled();
      expect(sensitiveUpsert).not.toHaveBeenCalled();
      expect(locationUpsert).not.toHaveBeenCalled();
    },
  );

  it('returns wrong_app when no profile row exists yet', async () => {
    candidateExists = false;
    const res = await post();
    expect(res.status).toBe(403);
    expect(profilesUpdate).not.toHaveBeenCalled();
  });

  it('returns a service-unavailable error when the role lookup fails', async () => {
    candidateLookupFailed = true;
    const res = await post();
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({ error: 'auth_check_failed' });
    expect(profilesUpdate).not.toHaveBeenCalled();
  });

  it('completes onboarding for a provider-candidate session without granting a role', async () => {
    const res = await post();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });

    const [payload] = profilesUpdate.mock.calls[0];
    expect(payload.registration_completed).toBe(true);
    expect(payload).not.toHaveProperty('role');

    expect(sensitiveUpsert).toHaveBeenCalledTimes(1);
    expect(locationUpsert).toHaveBeenCalledTimes(1);
  });

  it('propagates a failed profile write', async () => {
    profileUpdateFailed = true;
    const res = await post();
    expect(res.status).toBe(400);
    expect(sensitiveUpsert).not.toHaveBeenCalled();
  });
});
