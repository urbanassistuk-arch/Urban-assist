import { beforeEach, describe, expect, it, vi } from 'vitest';

const roleForPhone = vi.fn();
const signInWithOtp = vi.fn();
const limitIp = vi.fn();
const limitPhone = vi.fn();
const limitPhoneDaily = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  createServiceRole: () => ({ rpc: roleForPhone }),
  getSupabaseServer: async () => ({ auth: { signInWithOtp } }),
}));

vi.mock('@urban-assist/integrations/redis', () => ({
  otpIpRateLimit: () => ({ limit: limitIp }),
  otpPhoneRateLimit: () => ({ limit: limitPhone }),
  otpPhoneDailyRateLimit: () => ({ limit: limitPhoneDaily }),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/auth/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-real-ip': '203.0.113.10' },
      body: JSON.stringify(body),
    }) as any,
  );
}

describe('POST /api/auth/start (provider)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limitIp.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    limitPhone.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    limitPhoneDaily.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    roleForPhone.mockResolvedValue({ data: null, error: null });
    signInWithOtp.mockResolvedValue({ error: null });
  });

  it('checks per-phone 15m limit before role_for_phone', async () => {
    limitPhone.mockResolvedValueOnce({ success: false, reset: Date.now() + 90_000 });

    const res = await post({ phone: '07700900001' });

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(roleForPhone).not.toHaveBeenCalled();
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it('enforces daily per-phone limit before role_for_phone', async () => {
    limitPhoneDaily.mockResolvedValueOnce({ success: false, reset: Date.now() + 3600_000 });

    const res = await post({ phone: '07700900001' });

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(roleForPhone).not.toHaveBeenCalled();
  });

  it('returns 200 and sends provider OTP when within all limits', async () => {
    const res = await post({ phone: '07700900001' });

    expect(res.status).toBe(200);
    expect(roleForPhone).toHaveBeenCalledWith('role_for_phone', { p_phone: '+447700900001' });
    expect(signInWithOtp).toHaveBeenCalled();
  });
});
