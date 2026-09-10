import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const upsert = vi.fn();
const setCached = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser }, from: () => ({ upsert }) })),
}));
vi.mock('@urban-assist/integrations/redis', () => ({
  setCached,
  providerLocKey: (id: string) => `provider:loc:${id}`,
  TTL: { PROVIDER_LOC: 300 },
  lookupRateLimit: vi.fn(() => ({ limit: vi.fn(async () => ({ success: true })) })),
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
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
    upsert.mockResolvedValue({ error: null });
    setCached.mockResolvedValue(undefined);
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
});
