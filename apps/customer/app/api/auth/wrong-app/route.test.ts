import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const signOut = vi.fn(async () => ({ error: null }));

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { signOut } })),
}));
vi.mock('@urban-assist/db/middleware', () => ({
  authCookieName: () => 'sb-test-auth-token',
  hasAuthCookie: (cookies: { name: string }[], base: string) =>
    cookies.some((c) => c.name === base || c.name.startsWith(`${base}.`)),
}));

const mod = await import('./route');
const { POST } = mod;

describe('POST /api/auth/wrong-app (customer)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('does not expose a GET handler (prevents img/link CSRF sign-out)', () => {
    expect((mod as Record<string, unknown>).GET).toBeUndefined();
  });

  it('skips signOut when no auth cookie is present and 303-redirects preserving internal redirect', async () => {
    const req = new NextRequest('https://www.urbanassist.co.uk/api/auth/wrong-app', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ redirect: '/book' }).toString(),
    });

    const res = await POST(req);

    expect(res.status).toBe(303);
    expect(signOut).not.toHaveBeenCalled();
    expect(res.headers.get('location')).toBe(
      'https://www.urbanassist.co.uk/login?error=wrong_app&redirect=%2Fbook',
    );
  });

  it('signs out when auth cookie is present and sanitises external redirect targets', async () => {
    const req = new NextRequest(
      'https://www.urbanassist.co.uk/api/auth/wrong-app?redirect=https%3A%2F%2Fevil.example',
      {
        method: 'POST',
        headers: { cookie: 'sb-test-auth-token=abc' },
      },
    );

    const res = await POST(req);

    expect(res.status).toBe(303);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(res.headers.get('location')).toBe(
      'https://www.urbanassist.co.uk/login?error=wrong_app&redirect=%2F',
    );
  });
});
