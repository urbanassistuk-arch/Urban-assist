import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const upsert = vi.fn();
const setCached = vi.fn();
const stored: { current: { recorded_at: string } | null } = { current: null };
let userRole: string | null = 'provider';

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser },
    from: (table: string) =>
      table === 'profiles'
        ? {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: userRole ? { role: userRole } : null,
                  error: null,
                }),
              }),
            }),
          }
        : {
            upsert,
            select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: stored.current }) }) }),
          },
  })),
}));
const limitLocation = vi.fn(async () => ({ success: true, reset: Date.now() + 60_000 }));
vi.mock('@urban-assist/integrations/redis', () => ({
  setCached,
  providerLocKey: (id: string) => `provider:loc:${id}`,
  TTL: { PROVIDER_LOC: 300 },
  providerLocationRateLimit: vi.fn(() => ({ limit: limitLocation })),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/location', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
  );
}

describe('POST /api/provider location', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRole = 'provider';
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
    upsert.mockResolvedValue({ error: null });
    setCached.mockResolvedValue(undefined);
    limitLocation.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    stored.current = null;
  });

  it('returns 403 for a customer session and writes nothing', async () => {
    userRole = 'customer';

    const res = await post({ lat: 51.5, lng: -0.12 });

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('returns 400 on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/location', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('returns 401 without a session and writes nothing', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post({ lat: 51.5, lng: -0.12 });

    expect(res.status).toBe(401);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('rejects coordinates outside the valid ranges', async () => {
    const res = await post({ lat: 95, lng: -0.12 });

    expect(res.status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('persists the fix and mirrors it into the match-cascade cache', async () => {
    const res = await post({ lat: 51.5074, lng: -0.1278 });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ provider_id: 'provider-1', lat: 51.5074 }),
      expect.anything(),
    );
    expect(setCached).toHaveBeenCalledWith(
      expect.any(String),
      { lat: 51.5074, lng: -0.1278 },
      expect.any(Number),
    );
  });

  it('still succeeds when the Redis mirror is down — the DB write is the source of truth', async () => {
    setCached.mockRejectedValueOnce(new Error('redis down'));

    const res = await post({ lat: 51.5, lng: -0.1 });

    expect(res.status).toBe(200);
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('stores accuracy, fix time and source (P3)', async () => {
    const t = Date.now() - 5_000;
    await post({ lat: 51.5, lng: -0.12, accuracy: 18, timestamp: t, source: 'gps' });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ accuracy_m: 18, recorded_at: new Date(t).toISOString(), source: 'gps' }),
      expect.anything(),
    );
  });

  it('falls back to the original columns before the migration is applied', async () => {
    upsert.mockResolvedValueOnce({ error: { message: 'column "accuracy_m" does not exist' } });
    const res = await post({ lat: 51.5, lng: -0.12, accuracy: 18 });
    expect(res.status).toBe(200);
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(upsert.mock.calls[1][0]).not.toHaveProperty('accuracy_m');
  });

  it('ignores a fix older than the stored one (re-sent after a failure)', async () => {
    stored.current = { recorded_at: new Date().toISOString() };
    const res = await post({ lat: 51.5, lng: -0.12, timestamp: Date.now() - 600_000 });
    await expect(res.json()).resolves.toEqual({ ok: true, stale: true });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('returns 429 with Retry-After when providerLocationRateLimit triggers', async () => {
    limitLocation.mockResolvedValueOnce({ success: false, reset: Date.now() + 45_000 });

    const res = await post({ lat: 51.5, lng: -0.12 });

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(upsert).not.toHaveBeenCalled();
  });
});
