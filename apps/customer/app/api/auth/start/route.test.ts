import { beforeEach, describe, expect, it, vi } from 'vitest';

const roleForPhone = vi.fn();
const signInWithOtp = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  createServiceRole: () => ({ rpc: roleForPhone }),
  getSupabaseServer: async () => ({ auth: { signInWithOtp } }),
}));

vi.mock('@urban-assist/integrations/redis', () => ({
  otpIpRateLimit: () => ({ limit: async () => ({ success: true }) }),
  otpPhoneRateLimit: () => ({ limit: async () => ({ success: true }) }),
}));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/auth/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
  );
}

describe('POST /api/auth/start validation boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
