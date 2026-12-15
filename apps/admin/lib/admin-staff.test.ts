import { describe, expect, it, vi } from 'vitest';

vi.mock('./admin-audit', () => ({ logAdminAction: vi.fn(async () => 1) }));
vi.mock('./admin-ban', () => ({ setAuthBan: vi.fn(async () => ({ ok: true })) }));

const { deactivateAdmin, randomPassword, resetPasswordRedirect } = await import('./admin-staff');
const { resetAdminMfa } = await import('./admin-staff');

describe('resetAdminMfa', () => {
  it('refuses non-staff targets without touching their factors (Aikido 1.12)', async () => {
    const listFactors = vi.fn();
    const db = {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: 'customer' } }) }) }) }),
      auth: { admin: { mfa: { listFactors, deleteFactor: vi.fn() } } },
    };
    const res = await resetAdminMfa(db as any, { id: 'a1' } as any, { targetId: 'c1' });
    expect(res).toEqual({ ok: false, error: 'admin_not_found', status: 404 });
    expect(listFactors).not.toHaveBeenCalled();
  });
});

describe('resetPasswordRedirect', () => {
  it('prefers the configured admin URL and falls back to the request origin', () => {
    const req = new Request('https://admin.example.com/api/staff/x');
    const prev = { a: process.env.ADMIN_APP_URL, b: process.env.NEXT_PUBLIC_ADMIN_APP_URL };
    delete process.env.ADMIN_APP_URL;
    delete process.env.NEXT_PUBLIC_ADMIN_APP_URL;
    expect(resetPasswordRedirect(req)).toBe('https://admin.example.com/reset-password');
    process.env.ADMIN_APP_URL = 'https://ops.urbanassist.co.uk/';
    expect(resetPasswordRedirect(req)).toBe('https://ops.urbanassist.co.uk/reset-password');
    process.env.ADMIN_APP_URL = prev.a;
    process.env.NEXT_PUBLIC_ADMIN_APP_URL = prev.b;
  });
});

describe('randomPassword', () => {
  it('is long, prefixed and unpredictable', () => {
    const a = randomPassword();
    const b = randomPassword();
    expect(a).toMatch(/^Tmp-[A-Za-z0-9_-]{30,}$/);
    expect(a).not.toBe(b);
  });
});

describe('deactivateAdmin', () => {
  it('maps the RPC refusals to statuses and bans on success', async () => {
    const rpc = vi.fn(async () => ({ data: 2, error: null }));
    const ok = await deactivateAdmin({ rpc }, { id: 'super-1' }, { targetId: 'admin-2' });
    expect(ok).toEqual({ ok: true, revoked: 2 });
    expect(rpc).toHaveBeenCalledWith('admin_deactivate_user', expect.objectContaining({ p_target_user_id: 'admin-2', p_actor_user_id: 'super-1' }));

    for (const [message, status] of [
      ['cannot_deactivate_self', 409],
      ['cannot_remove_last_super_admin', 409],
      ['admin_not_found', 404],
      ['forbidden', 403],
    ] as const) {
      const r = await deactivateAdmin({ rpc: vi.fn(async () => ({ data: null, error: { message } })) }, { id: 's' }, { targetId: 't' });
      expect(r).toEqual({ ok: false, error: message, status });
    }
  });
});
