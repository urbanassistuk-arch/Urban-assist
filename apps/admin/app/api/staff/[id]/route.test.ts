import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _clearMemoryRateLimitsForTests } from '@urban-assist/integrations/redis';

const requireAdminPermission = vi.fn();
const deactivateAdmin = vi.fn();
const generateAdminResetLink = vi.fn();
const resetAdminMfa = vi.fn();

vi.mock('../../../../lib/admin-auth', async (orig) => {
  const actual = await orig<typeof import('../../../../lib/admin-auth')>();
  return { getAuthErrorStatus: actual.getAuthErrorStatus, requireAdminPermission };
});
vi.mock('../../../../lib/admin-staff', () => ({
  deactivateAdmin,
  generateAdminResetLink,
  resetAdminMfa,
}));

const { DELETE, POST } = await import('./route');

const VALID_ID = 'd0000000-0000-4000-8000-000000000001';

describe('admin staff/[id] authorization, rate limit & safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _clearMemoryRateLimitsForTests();
  });

  it('returns 404 on non-uuid id for DELETE and POST', async () => {
    const del = await DELETE(new Request('http://local/api/staff/bad', { method: 'DELETE' }), {
      params: Promise.resolve({ id: 'bad' }),
    });
    expect(del.status).toBe(404);

    const post = await POST(
      new Request('http://local/api/staff/bad', { method: 'POST', body: '{}' }),
      { params: Promise.resolve({ id: 'bad' }) },
    );
    expect(post.status).toBe(404);
    expect(requireAdminPermission).not.toHaveBeenCalled();
  });

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s on DELETE and POST auth failure', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));
    const del = await DELETE(new Request(`http://local/api/staff/${VALID_ID}`, { method: 'DELETE' }), {
      params: Promise.resolve({ id: VALID_ID }),
    });
    expect(del.status).toBe(status);

    requireAdminPermission.mockRejectedValueOnce(new Error(error));
    const post = await POST(
      new Request(`http://local/api/staff/${VALID_ID}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'reset_mfa' }),
      }),
      { params: Promise.resolve({ id: VALID_ID }) },
    );
    expect(post.status).toBe(status);
  });

  it('returns 400 invalid_json on malformed POST JSON', async () => {
    requireAdminPermission.mockResolvedValueOnce({ db: {}, user: { id: 'super-1' } });

    const res = await POST(
      new Request(`http://local/api/staff/${VALID_ID}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }),
      { params: Promise.resolve({ id: VALID_ID }) },
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs internal errors returned from helper results', async () => {
    requireAdminPermission.mockResolvedValueOnce({ db: {}, user: { id: 'super-1' } });
    deactivateAdmin.mockResolvedValueOnce({
      ok: false,
      status: 500,
      error: 'relation "admin_user_roles" violates check constraint',
    });

    const res = await DELETE(new Request(`http://local/api/staff/${VALID_ID}`, { method: 'DELETE' }), {
      params: Promise.resolve({ id: VALID_ID }),
    });

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: 'deactivate_failed' });
  });

  it('shares a 20 req / 15 min write rate limit across POST and DELETE', async () => {
    requireAdminPermission.mockResolvedValue({ db: {}, user: { id: 'super-rl' } });
    resetAdminMfa.mockResolvedValue({ ok: true, removed: 1 });
    deactivateAdmin.mockResolvedValue({ ok: true, revoked: 1 });

    for (let i = 0; i < 20; i++) {
      const res = await POST(
        new Request(`http://local/api/staff/${VALID_ID}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'reset_mfa' }),
        }),
        { params: Promise.resolve({ id: VALID_ID }) },
      );
      expect(res.status).toBe(200);
    }

    const limited = await DELETE(new Request(`http://local/api/staff/${VALID_ID}`, { method: 'DELETE' }), {
      params: Promise.resolve({ id: VALID_ID }),
    });
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();
    await expect(limited.json()).resolves.toEqual({ error: 'too_many_requests' });
  });
});
