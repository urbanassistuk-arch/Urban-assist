import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminRole = vi.fn();
const limitPassword = vi.fn();

const createClient = vi.fn();
vi.mock('@supabase/supabase-js', () => ({ createClient }));
vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(),
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/integrations/redis', () => ({
  adminPasswordRateLimit: () => ({ limit: limitPassword }),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));
vi.mock('../../../../lib/admin-auth', () => ({
  requireAdminRole,
  requireAdminPermission: vi.fn(),
}));
vi.mock('../../../../lib/admin-policy', () => ({
  ROLE_OPTIONS: [{ code: 'super_admin' }, { code: 'analyst' }],
}));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/auth/password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

describe('POST /api/auth/password boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limitPassword.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
  });

  it('blocks unauthenticated callers with 401 before any client is created', async () => {
    requireAdminRole.mockRejectedValueOnce(new Error('unauthorized'));

    const res = await post({ currentPassword: 'a', newPassword: 'b'.repeat(12) });

    expect(res.status).toBe(401);
    // The name claims it: the throwaway verification client must never be built.
    expect(createClient).not.toHaveBeenCalled();
  });

  it('maps a role failure to 403', async () => {
    requireAdminRole.mockRejectedValueOnce(new Error('forbidden'));

    const res = await post({ currentPassword: 'a', newPassword: 'b'.repeat(12) });

    expect(res.status).toBe(403);
  });

  it('rejects a short replacement password without touching Supabase', async () => {
    requireAdminRole.mockResolvedValueOnce({
      db: {},
      user: { id: 'admin-1' },
      roles: ['super_admin'],
    });

    const res = await post({ currentPassword: 'a', newPassword: 'short' });

    expect(res.status).toBe(400);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('returns 429 with Retry-After when adminPasswordRateLimit triggers', async () => {
    requireAdminRole.mockResolvedValueOnce({
      db: {},
      user: { id: 'admin-1' },
      roles: ['super_admin'],
    });
    limitPassword.mockResolvedValueOnce({ success: false, reset: Date.now() + 90_000 });

    const res = await post({ currentPassword: 'a', newPassword: 'b'.repeat(12) });

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(createClient).not.toHaveBeenCalled();
  });
});
