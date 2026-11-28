import { beforeEach, describe, expect, it, vi } from 'vitest';

const signInWithPassword = vi.fn();
const signOut = vi.fn();
const listFactors = vi.fn();
const challenge = vi.fn();
const enroll = vi.fn();
const unenroll = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { signInWithPassword, signOut, mfa: { listFactors, challenge, enroll, unenroll } },
  })),
}));
vi.mock('@urban-assist/integrations/redis', () => ({
  adminLoginRateLimit: () => ({ limit: limitLogin }),
  adminLoginIpRateLimit: () => ({ limit: limitLoginIp }),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));
const limitLogin = vi.fn(async () => ({ success: true, reset: Date.now() + 60_000 }));
const limitLoginIp = vi.fn(async () => ({ success: true, reset: Date.now() + 60_000 }));
vi.mock('@urban-assist/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@urban-assist/utils')>()),
  getClientIp: () => '203.0.113.7',
}));
vi.mock('../../../../lib/admin-login', () => ({ getAdminMembership: getAdminMembership }));
const getAdminMembership = vi.fn();

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

describe('POST /api/auth/login', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limitLogin.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    limitLoginIp.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    getAdminMembership.mockResolvedValue({ role: 'super_admin' });
    listFactors.mockResolvedValue({
      data: { all: [], totp: [] },
      error: null,
    });
    signInWithPassword.mockResolvedValue({
      data: { user: { id: 'admin-1' } },
      error: null,
    });
  });

  it('rejects a malformed body with 400', async () => {
    const res = await post({ email: 'not-an-email' });

    expect(res.status).toBe(400);
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it('returns 401 on bad credentials', async () => {
    signInWithPassword.mockResolvedValueOnce({
      data: {},
      error: new Error('Invalid login credentials'),
    });

    const res = await post({ email: 'a@b.co', password: 'x' });

    expect(res.status).toBe(401);
    expect(getAdminMembership).not.toHaveBeenCalled();
  });

  it('signs out and returns 403 when the account is not an admin', async () => {
    getAdminMembership.mockRejectedValueOnce(new Error('not an admin'));

    const res = await post({ email: 'a@b.co', password: 'x' });

    expect(res.status).toBe(403);
    expect(signOut).toHaveBeenCalled();
  });

  it('returns the verified factor without minting a challenge — never re-enrolls', async () => {
    listFactors.mockResolvedValueOnce({
      data: {
        all: [{ id: 'f1', status: 'verified', factor_type: 'totp' }],
        totp: [{ id: 'f1', status: 'verified', factor_type: 'totp' }],
      },
      error: null,
    });

    const res = await post({ email: 'a@b.co', password: 'x' });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({ mfa_required: true, factor_id: 'f1' });
    // The challenge is minted per submitted code in /api/auth/mfa/verify; one created
    // here would expire while the person opens their authenticator.
    expect(challenge).not.toHaveBeenCalled();
    expect(enroll).not.toHaveBeenCalled();
  });

  it('enrolls a fresh factor when none is verified, after cleaning stale unverified ones', async () => {
    listFactors.mockResolvedValueOnce({
      data: {
        all: [{ id: 'stale', status: 'unverified', factor_type: 'totp' }],
        totp: [],
      },
      error: null,
    });
    unenroll.mockResolvedValue({ data: {}, error: null });
    enroll.mockResolvedValueOnce({
      data: { id: 'f_new', totp: { qr_code: 'qr', secret: 'sec' } },
      error: null,
    });

    const res = await post({ email: 'a@b.co', password: 'x' });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({
      mfa_enrollment_required: true,
      factor_id: 'f_new',
      qr_code: 'qr',
      secret: 'sec',
    });
    expect(unenroll).toHaveBeenCalledWith({ factorId: 'stale' });
  });

  it('fails closed with 500 when factors cannot be listed', async () => {
    listFactors.mockResolvedValueOnce({ data: null, error: new Error('boom') });

    const res = await post({ email: 'a@b.co', password: 'x' });

    expect(res.status).toBe(500);
    expect(signOut).toHaveBeenCalled();
    expect(challenge).not.toHaveBeenCalled();
    expect(enroll).not.toHaveBeenCalled();
  });

  it('returns 429 when the login rate limit is hit, before touching Supabase auth', async () => {
    limitLogin.mockResolvedValueOnce({ success: false, reset: Date.now() + 45_000 });

    const res = await post({ email: 'a@b.co', password: 'x' });

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it('returns 429 on per-IP password spraying before touching Supabase auth', async () => {
    limitLoginIp.mockResolvedValueOnce({ success: false, reset: Date.now() + 120_000 });

    const res = await post({ email: 'victim@b.co', password: 'guess' });

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(signInWithPassword).not.toHaveBeenCalled();
  });
});
