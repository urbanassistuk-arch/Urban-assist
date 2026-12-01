import { beforeEach, describe, expect, it, vi } from 'vitest';

const signInWithOtp = vi.fn();
const rpc = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { signInWithOtp } })),
  createServiceRole: vi.fn(() => ({ rpc })),
}));
vi.mock('@urban-assist/integrations/redis', () => ({
  otpIpRateLimit: () => ({ limit: async () => ({ success: true }) }),
  otpPhoneRateLimit: () => ({ limit: async () => ({ success: true }) }),
  otpPhoneDailyRateLimit: () => ({ limit: async () => ({ success: true }) }),
  rateLimited: () => Response.json({ error: 'too_many_requests' }, { status: 429 }),
}));

const { POST } = await import('./route');

function postRaw(body: string) {
  return POST(
    new Request('http://local/api/auth/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    }) as any,
  );
}

describe('POST /api/auth/start JSON & null safety', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns 400 invalid_json on malformed JSON', async () => {
    const res = await postRaw('{bad');
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(['null', '[]', '"string"', '123', JSON.stringify({ mode: 'phone', value: null }), JSON.stringify({ mode: 'phone', value: 447700900001 })])(
    'returns 400 Missing value without crashing on %s',
    async (payload) => {
      const res = await postRaw(payload);
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: 'Missing value' });
      expect(rpc).not.toHaveBeenCalled();
    },
  );
});
