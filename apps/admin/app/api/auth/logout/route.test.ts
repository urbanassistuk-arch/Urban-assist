import { beforeEach, describe, expect, it, vi } from 'vitest';

const signOut = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser: vi.fn(async () => ({ data: { user: null } })), signOut },
  })),
}));

const { POST } = await import('./route');

describe('POST /api/auth/logout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ends the session and redirects to the login page', async () => {
    const res = await POST({
      nextUrl: new URL('http://local/api/auth/logout'),
    } as any);

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://local/login');
  });
});
