import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminRole = vi.fn();
const getAdminProviderDetail = vi.fn();
const setAuthBan = vi.fn();
const updateUserProfile = vi.fn();
const revokeUserSessions = vi.fn();
const removeUserDevice = vi.fn();
const sendAdminNotification = vi.fn();
const permissionsFromRoles = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({ requireAdminRole }));
vi.mock('../../../../lib/admin-providers', () => ({ getAdminProviderDetail }));
vi.mock('../../../../lib/admin-ban', () => ({ setAuthBan }));
vi.mock('../../../../lib/admin-audit', () => ({ logAdminAction: vi.fn() }));
vi.mock('../../../../lib/request-context', () => ({
  getRequestContext: () => ({ ipAddress: '127.0.0.1', userAgent: 'vitest' }),
}));
vi.mock('../../../../lib/admin-policy', () => ({ permissionsFromRoles }));
vi.mock('../../../../lib/admin-users', () => ({
  updateUserProfile,
  revokeUserSessions,
  removeUserDevice,
}));
vi.mock('../../../../lib/admin-notifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../lib/admin-notifications')>();
  return { ...actual, sendAdminNotification };
});

const { GET, PATCH } = await import('./route');
const PROV_ID = 'b0000000-0000-4000-8000-000000000001';

function patch(body: unknown) {
  return PATCH(
    new Request(`http://local/api/providers/${PROV_ID}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id: PROV_ID }) },
  );
}

describe('PATCH /api/providers/[id] error scrubbing & ban handling', () => {
  let rpc: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    permissionsFromRoles.mockReturnValue({
      can_manage_providers: true,
      can_manage_users: true,
    });
    // message looks up the target's role first (Aikido 1.11).
    const from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: 'provider' } }) }) }) });
    requireAdminRole.mockResolvedValue({
      db: { rpc, from },
      user: { id: 'admin-1' },
      roles: ['super_admin'],
    });
  });

  it('omits ban.error detail when setAuthBan fails on block', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      setAuthBan.mockResolvedValueOnce({ ok: false, error: 'supabase auth 500 internal detail' });
      const res = await patch({ action: 'block', reason: 'abuse confirmed' });
      expect(res.status).toBe(502);
      const body = await res.json();
      expect(body).toEqual({ error: 'auth_ban_failed', isBlocked: true });
      expect(body).not.toHaveProperty('detail');
      expect(JSON.stringify(body)).not.toContain('supabase auth');
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });

  it('scrubs DB errors on profile/revoke/remove/message while preserving phone validation prose', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      updateUserProfile.mockResolvedValueOnce({
        ok: false,
        error: 'duplicate key value violates unique constraint "profiles_phone_key"',
        status: 400,
      });
      const dbErrRes = await patch({ action: 'profile', full_name: 'Sam', phone: '07700900123' });
      expect(dbErrRes.status).toBe(400);
      await expect(dbErrRes.json()).resolves.toEqual({ error: 'profile_update_failed' });

      updateUserProfile.mockResolvedValueOnce({
        ok: false,
        error: 'Enter a valid UK mobile or landline number.',
        status: 400,
      });
      const proseRes = await patch({ action: 'profile', full_name: 'Sam', phone: 'bad' });
      expect(proseRes.status).toBe(400);
      await expect(proseRes.json()).resolves.toEqual({ error: 'Enter a valid UK mobile or landline number.' });

      revokeUserSessions.mockResolvedValueOnce({ ok: false, error: 'permission denied for relation sessions', status: 400 });
      const revRes = await patch({ action: 'revoke_sessions' });
      expect(revRes.status).toBe(400);
      await expect(revRes.json()).resolves.toEqual({ error: 'revoke_sessions_failed' });

      removeUserDevice.mockResolvedValueOnce({ ok: false, error: 'column "device_id" does not exist', status: 400 });
      const devRes = await patch({ action: 'remove_device', token: 'tok-12345678' });
      expect(devRes.status).toBe(400);
      await expect(devRes.json()).resolves.toEqual({ error: 'remove_device_failed' });

      sendAdminNotification.mockResolvedValueOnce({ ok: false, error: 'violates foreign key constraint' });
      const msgRes = await patch({ action: 'message', title: 'Hi', body: 'Message body' });
      expect(msgRes.status).toBe(400);
      await expect(msgRes.json()).resolves.toEqual({ error: 'notification_failed' });
    } finally {
      errSpy.mockRestore();
    }
  });

  it('preserves 403 status when db.rpc throws a plain PostgREST forbidden object', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'forbidden' } });
    const res = await patch({ action: 'note', note: 'test internal note' });
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
  });

  it('preserves 401/403 status on GET for plain { message } auth errors', async () => {
    getAdminProviderDetail.mockRejectedValueOnce({ message: 'forbidden' });
    const denied = await GET(new Request(`http://local/api/providers/${PROV_ID}`) as any, {
      params: Promise.resolve({ id: PROV_ID }),
    });
    expect(denied.status).toBe(403);
    await expect(denied.json()).resolves.toEqual({ error: 'forbidden' });

    getAdminProviderDetail.mockRejectedValueOnce({ message: 'unauthorized' });
    const unauth = await GET(new Request(`http://local/api/providers/${PROV_ID}`) as any, {
      params: Promise.resolve({ id: PROV_ID }),
    });
    expect(unauth.status).toBe(401);
    await expect(unauth.json()).resolves.toEqual({ error: 'unauthorized' });
  });
});
