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

  function post(body: unknown, headers: Record<string, string> = {}) {
    return POST(
      new Request('http://local/api/auth/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
      }) as any,
    );
  }

  describe('POST /api/auth/start validation boundary', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      limitIp.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
      limitPhone.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
      limitPhoneDaily.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
      roleForPhone.mockResolvedValue({ data: null, error: null });
      signInWithOtp.mockResolvedValue({ error: null });
    });

    it('rejects a malformed referral code before any service-role call', async () => {
      const res = await post({ mode: 'phone', value: '+447700900001', referralCode: 42 });

      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: 'Invalid referral code' });
      expect(roleForPhone).not.toHaveBeenCalled();
      expect(signInWithOtp).not.toHaveBeenCalled();
    });

    it('rejects a missing value', async () => {
      const res = await post({ mode: 'phone' });

      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: 'Missing value' });
      expect(roleForPhone).not.toHaveBeenCalled();
    });

    it('rejects email mode', async () => {
      const res = await post({ mode: 'email', value: 'customer@example.com' });

      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({
        error: 'Only phone verification is supported.',
      });
      expect(roleForPhone).not.toHaveBeenCalled();
    });

    it('rejects a malformed UK/India phone number', async () => {
      const res = await post({ mode: 'phone', value: '+123456789' });

      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({
        error:
          'We only support registration with valid UK (+44) or Indian (+91) mobile numbers at this time.',
      });
      expect(roleForPhone).not.toHaveBeenCalled();
    });

    it('checks per-phone 15m limit before role_for_phone and returns Retry-After', async () => {
      limitPhone.mockResolvedValueOnce({ success: false, reset: Date.now() + 120_000 });

      const res = await post({ mode: 'phone', value: '07700900001' });

      expect(res.status).toBe(429);
      expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
      expect(roleForPhone).not.toHaveBeenCalled();
      expect(signInWithOtp).not.toHaveBeenCalled();
    });

    it('enforces the daily per-phone OTP cap before role_for_phone', async () => {
      limitPhoneDaily.mockResolvedValueOnce({ success: false, reset: Date.now() + 3_600_000 });

      const res = await post({ mode: 'phone', value: '07700900001' });

      expect(res.status).toBe(429);
      expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
      expect(roleForPhone).not.toHaveBeenCalled();
      expect(signInWithOtp).not.toHaveBeenCalled();
    });

    it('passes a valid phone through the gate to the mocked service-role client', async () => {
      const res = await post({ mode: 'phone', value: '07700900001' });

      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ ok: true });
      expect(roleForPhone).toHaveBeenCalledWith('role_for_phone', {
        p_phone: '+447700900001',
      });
      expect(signInWithOtp).toHaveBeenCalledWith({
        phone: '+447700900001',
        options: { shouldCreateUser: true, data: undefined },
      });
    });
  });
