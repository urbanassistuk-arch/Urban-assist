import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _clearMemoryRateLimitsForTests } from '@urban-assist/integrations/redis';

const getUser = vi.fn();
const getAuthenticatorAssuranceLevel = vi.fn();
const from = vi.fn();
const rpc = vi.fn();
const createUser = vi.fn();
const deleteUser = vi.fn();
const listFactors = vi.fn();
const createServiceRole = vi.fn(() => ({
  from,
  rpc,
  auth: { admin: { createUser, deleteUser, mfa: { listFactors } } },
}));

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser, mfa: { getAuthenticatorAssuranceLevel } },
  })),
  createServiceRole,
}));
vi.mock('../../../lib/admin-policy', () => ({ permissionsFromRoles: vi.fn(() => ({})) }));
vi.mock('../../../lib/admin-audit', () => ({ logAdminAction: vi.fn() }));
vi.mock('../../../lib/admin-staff', () => ({
  generateAdminResetLink: vi.fn().mockResolvedValue({ ok: false }),
  randomPassword: vi.fn(() => 'Str0ngTempPass!1234'),
}));

const { GET, POST, PATCH } = await import('./route');

function superAdminMembershipMock(extra?: () => any) {
  from.mockImplementation((table: string) => {
    if (table === 'admin_user_roles') {
      const builder: any = {
        select: () => builder,
        eq: () => builder,
        then: (resolve: (value: unknown) => unknown) =>
          Promise.resolve({ data: [{ admin_roles: { code: 'super_admin' } }], error: null }).then(resolve),
      };
      return builder;
    }
    return extra ? extra() : { select: () => ({ in: () => ({ in: () => Promise.resolve({ data: [], error: null }) }) }) };
  });
}

describe('admin staff authorization, rate limits & error safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _clearMemoryRateLimitsForTests();
    getUser.mockResolvedValue({ data: { user: { id: 'admin-1' } } });
    getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal2' }, error: null });
  });

  it('returns 403 for an authenticated admin without super-admin authority', async () => {
    const membershipBuilder: any = {
      select: () => membershipBuilder,
      eq: () => membershipBuilder,
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: [{ admin_roles: { code: 'support_agent' } }], error: null }).then(resolve),
    };
    from.mockReturnValue(membershipBuilder);

    const res = await GET();

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(createServiceRole).toHaveBeenCalledTimes(1);
  });

  it('returns 401 without a session and does not create a service-role client', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await GET();

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: 'unauthorized' });
    expect(createServiceRole).not.toHaveBeenCalled();
  });

  it('returns 400 invalid_json on malformed POST and PATCH payloads', async () => {
    superAdminMembershipMock();

    const postRes = await POST(
      new Request('http://local/api/staff', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }),
    );
    expect(postRes.status).toBe(400);
    await expect(postRes.json()).resolves.toEqual({ error: 'invalid_json' });

    const patchRes = await PATCH(
      new Request('http://local/api/staff', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }),
    );
    expect(patchRes.status).toBe(400);
    await expect(patchRes.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw database errors on GET, POST, and PATCH', async () => {
    from.mockImplementation((table: string) => {
      if (table === 'admin_user_roles') {
        const builder: any = {
          select: () => builder,
          eq: () => builder,
          then: (resolve: (value: unknown) => unknown, reject: (err: unknown) => unknown) => {
            if (from.mock.calls.length === 1) {
              return Promise.resolve({ data: [{ admin_roles: { code: 'super_admin' } }], error: null }).then(resolve);
            }
            return Promise.resolve({ data: null, error: new Error('relation "pg_shadow" denied') }).then(resolve, reject);
          },
        };
        return builder;
      }
      return {};
    });

    const getRes = await GET();
    expect(getRes.status).toBe(400);
    await expect(getRes.json()).resolves.toEqual({ error: 'staff_load_failed' });

    superAdminMembershipMock();
    createUser.mockResolvedValueOnce({ data: null, error: new Error('duplicate key value violates unique constraint') });
    const postRes = await POST(
      new Request('http://local/api/staff', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'new@example.com', full_name: 'New Admin', roles: ['analyst'] }),
      }),
    );
    expect(postRes.status).toBe(400);
    await expect(postRes.json()).resolves.toEqual({ error: 'staff_create_failed' });

    rpc.mockResolvedValueOnce({ data: null, error: new Error('function set_admin_user_roles missing') });
    const patchRes = await PATCH(
      new Request('http://local/api/staff', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ profile_id: 'd0000000-0000-4000-8000-000000000001', roles: ['analyst'] }),
      }),
    );
    expect(patchRes.status).toBe(400);
    await expect(patchRes.json()).resolves.toEqual({ error: 'staff_update_failed' });
  });

  it('rate-limits GET after 30 requests and POST/PATCH writes after 20 requests', async () => {
    superAdminMembershipMock();
    rpc.mockResolvedValue({ data: [], error: null });

    for (let i = 0; i < 30; i++) {
      const res = await GET();
      expect(res.status).toBe(200);
    }
    const limitedGet = await GET();
    expect(limitedGet.status).toBe(429);

    for (let i = 0; i < 20; i++) {
      const res = await PATCH(
        new Request('http://local/api/staff', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ profile_id: 'd0000000-0000-4000-8000-000000000001', roles: ['analyst'] }),
        }),
      );
      expect(res.status).toBe(200);
    }
    const limitedWrite = await POST(
      new Request('http://local/api/staff', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'x@example.com', full_name: 'X', roles: ['analyst'] }),
      }),
    );
    expect(limitedWrite.status).toBe(429);
    expect(limitedWrite.headers.get('Retry-After')).toBeTruthy();
  });

  it('reports mfa_enrolled status (verified TOTP = true, none = false, lookup error = null)', async () => {
    from.mockImplementation((table: string) => {
      if (table === 'admin_user_roles') {
        const rows =
          from.mock.calls.length === 1
            ? [{ admin_roles: { code: 'super_admin' } }]
            : [
                { user_id: 'adm-enrolled', admin_roles: { code: 'super_admin' }, profile: { full_name: 'A', email: 'a@example.com', role: 'admin' } },
                { user_id: 'adm-missing', admin_roles: { code: 'analyst' }, profile: { full_name: 'B', email: 'b@example.com', role: 'admin' } },
                { user_id: 'adm-err', admin_roles: { code: 'analyst' }, profile: { full_name: 'C', email: 'c@example.com', role: 'admin' } },
              ];
        const builder: any = {
          select: () => builder,
          eq: () => builder,
          then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(resolve),
        };
        return builder;
      }
      return { select: () => ({ in: () => ({ in: () => Promise.resolve({ data: [], error: null }) }) }) };
    });
    rpc.mockResolvedValue({ data: [], error: null });
    listFactors.mockImplementation(async ({ userId }: { userId: string }) => {
      if (userId === 'adm-enrolled') {
        return { data: { factors: [{ factor_type: 'totp', status: 'verified' }] }, error: null };
      }
      if (userId === 'adm-missing') {
        return { data: { factors: [{ factor_type: 'totp', status: 'unverified' }] }, error: null };
      }
      return { data: null, error: new Error('auth_timeout') };
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual([
      expect.objectContaining({ profile_id: 'adm-enrolled', mfa_enrolled: true }),
      expect.objectContaining({ profile_id: 'adm-missing', mfa_enrolled: false }),
      expect.objectContaining({ profile_id: 'adm-err', mfa_enrolled: null }),
    ]);
  });
});
