import { describe, expect, it, vi } from 'vitest';

const updateSupabaseSession = vi.fn((_req: unknown, opts: { isProtectedRoute: boolean }) => opts);
vi.mock('@urban-assist/db/middleware', () => ({ updateSupabaseSession }));

const { proxy } = await import('../proxy');

const isProtected = (path: string) =>
  (proxy({ nextUrl: new URL(`https://provider.urbanassist.co.uk${path}`) } as any) as any).isProtectedRoute;

describe('provider proxy public paths', () => {
  // Regression (on-device 2026-11-05): /sw.js 307'd to /login, and browsers refuse
  // to register a worker whose script redirects — no SW ever installed.
  it('serves service worker scripts and wrong-app interstitial without a session', () => {
    expect(isProtected('/sw.js')).toBe(false);
    expect(isProtected('/firebase-messaging-sw.js')).toBe(false);
    expect(isProtected('/wrong-app')).toBe(false);
  });

  it('keeps app pages behind the session check', () => {
    expect(isProtected('/')).toBe(true);
    expect(isProtected('/jobs/b0000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isProtected('/sw.js.map')).toBe(true);
  });
});
