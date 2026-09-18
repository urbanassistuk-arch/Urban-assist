import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const signOut = vi.fn();
const challenge = vi.fn();
const verify = vi.fn();
const getAdminMembership = vi.fn();
const auditAdminLogin = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser, signOut, mfa: { challenge, verify } },
  })),
}));
vi.mock('@urban-assist/integrations/redis', () => ({
  adminMfaRateLimit: () => ({ limit: limitMfa }),
}));
const limitMfa = vi.fn(async () => ({ success: true }));
vi.mock('../../../../../lib/admin-login', () => ({
  getAdminMembership,
  auditAdminLogin,
}));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/auth/mfa/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

describe('POST /api/auth/mfa/verify', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limitMfa.mockResolvedValue({ success: true });
    getUser.mockResolvedValue({ data: { user: { id: 'admin-1' } } });
    getAdminMembership.mockResolvedValue({ role: 'super_admin' });
    challenge.mockResolvedValue({ data: { id: 'ch_1' }, error: null });
    verify.mockResolvedValue({ data: {}, error: null });
  });

  it('rejects a malformed code before touching MFA state', async () => {
    const res = await post({ factor_id: 'f1', code: '12ab' });

    expect(res.status).toBe(400);
    expect(verify).not.toHaveBeenCalled();
  });

  it('returns 401 when the session is gone', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post({ factor_id: 'f1', code: '123456' });

    expect(res.status).toBe(401);
    expect(getAdminMembership).not.toHaveBeenCalled();
  });

  it('signs out non-admins instead of verifying them', async () => {
    getAdminMembership.mockRejectedValueOnce(new Error('not an admin'));

    const res = await post({ factor_id: 'f1', code: '123456' });

    expect(res.status).toBe(403);
    expect(signOut).toHaveBeenCalled();
    expect(verify).not.toHaveBeenCalled();
  });

  it('always mints its own challenge, ignoring any supplied id', async () => {
    const res = await post({ factor_id: 'f1', code: '123456' });

    expect(res.status).toBe(200);
    expect(challenge).toHaveBeenCalledWith({ factorId: 'f1' });
    expect(verify).toHaveBeenCalledWith({
      factorId: 'f1',
      challengeId: 'ch_1',
      code: '123456',
    });
    expect(auditAdminLogin).toHaveBeenCalledTimes(1);
    expect(auditAdminLogin.mock.calls[0]?.[0]).toBe('admin-1');
  });

  it('rejects a wrong code as 400 and audits nothing', async () => {
    verify.mockResolvedValueOnce({ data: null, error: new Error('bad code') });

    const res = await post({ factor_id: 'f1', challenge_id: 'ch_9', code: '000000' });

    expect(res.status).toBe(400);
    // A stale challenge_id from the password step is ignored; a fresh one is minted so a
    // slow authenticator lookup cannot surface as "that code is invalid".
    expect(challenge).toHaveBeenCalledWith({ factorId: 'f1' });
    expect(verify).toHaveBeenCalledWith({ factorId: 'f1', challengeId: 'ch_1', code: '000000' });
    expect(auditAdminLogin).not.toHaveBeenCalled();
  });

  it('returns 429 when the MFA rate limit is hit, before verifying the code', async () => {
    limitMfa.mockResolvedValueOnce({ success: false });

    const res = await post({ factor_id: 'f1', challenge_id: 'ch_9', code: '000000' });

    expect(res.status).toBe(429);
    expect(verify).not.toHaveBeenCalled();
    expect(auditAdminLogin).not.toHaveBeenCalled();
  });
});
