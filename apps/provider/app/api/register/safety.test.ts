import { beforeEach, describe, expect, it, vi } from 'vitest';

const authGetUser = vi.fn();
const profileSelect = vi.fn();
const profileUpdate = vi.fn();
const profileUpdateResult = vi.fn();
const sensitiveUpsert = vi.fn();
const locationUpsert = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: async () => ({ auth: { getUser: authGetUser } }),
  createServiceRole: () => ({
    from: (table: string) => {
      if (table === 'profiles') {
        let mode: 'select' | 'update' = 'select';
        const builder: any = {
          select: () => builder,
          update: (...args: unknown[]) => {
            mode = 'update';
            profileUpdate(...args);
            return builder;
          },
          eq: () => builder,
          maybeSingle: () => (mode === 'update' ? profileUpdateResult() : profileSelect()),
        };
        return builder;
      }
      if (table === 'provider_sensitive_details') {
        return { upsert: (...args: unknown[]) => sensitiveUpsert(...args) };
      }
      if (table === 'provider_location') {
        return { upsert: (...args: unknown[]) => locationUpsert(...args) };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  }),
}));

vi.mock('@urban-assist/integrations/postcode', () => ({
  lookupPostcode: vi.fn(async () => ({ lat: 51.5, lng: -0.12 })),
}));

vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: async () => ({ success: true }) }),
}));

const { POST } = await import('./route');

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

function post(body: unknown) {
  return POST(
    new Request('http://local/api/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
  );
}

describe('POST /api/register JSON & error safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authGetUser.mockResolvedValue({ data: { user: { id: 'prov-1' } } });
    profileSelect.mockResolvedValue({ data: { id: 'prov-1', role: 'provider' }, error: null });
    profileUpdateResult.mockResolvedValue({ data: { id: 'prov-1' }, error: null });
    sensitiveUpsert.mockResolvedValue({ error: null });
    locationUpsert.mockResolvedValue({ error: null });
  });

  it('400s with invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw database error messages on profiles update failure', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      profileUpdateResult.mockResolvedValueOnce({
        data: null,
        error: {
          code: '23514',
          message: 'new row for relation "profiles" violates check constraint',
        },
      });
      const res = await post(VALID_BODY);
      expect(profileUpdate).toHaveBeenCalledTimes(1);
      expect(sensitiveUpsert).not.toHaveBeenCalled();
      expect(locationUpsert).not.toHaveBeenCalled();
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body).toEqual({ error: 'registration_failed' });
      expect(JSON.stringify(body)).not.toContain('profiles');
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });

  it('scrubs raw database error messages on provider_sensitive_details upsert failure', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      sensitiveUpsert.mockResolvedValueOnce({
        error: {
          code: '23514',
          message: 'relation "provider_sensitive_details" violates check constraint',
        },
      });
      const res = await post(VALID_BODY);
      expect(profileUpdate).toHaveBeenCalledTimes(1);
      expect(sensitiveUpsert).toHaveBeenCalledTimes(1);
      expect(locationUpsert).not.toHaveBeenCalled();
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body).toEqual({ error: 'registration_failed' });
      expect(JSON.stringify(body)).not.toContain('provider_sensitive_details');
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });

  it('scrubs raw database error messages on provider_location upsert failure', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      locationUpsert.mockResolvedValueOnce({
        error: {
          code: '42501',
          message: 'new row violates row-level security policy for table "provider_location"',
        },
      });
      const res = await post(VALID_BODY);
      expect(profileUpdate).toHaveBeenCalledTimes(1);
      expect(sensitiveUpsert).toHaveBeenCalledTimes(1);
      expect(locationUpsert).toHaveBeenCalledTimes(1);
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body).toEqual({ error: 'registration_failed' });
      expect(JSON.stringify(body)).not.toContain('provider_location');
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });
});
