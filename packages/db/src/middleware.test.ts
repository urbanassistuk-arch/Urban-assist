import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { getUser, createServerClient } = vi.hoisted(() => {
  const getUser = vi.fn();
  const createServerClient = vi.fn(() => ({
    auth: {
      getUser,
      mfa: { getAuthenticatorAssuranceLevel: vi.fn() },
    },
  }));
  return { getUser, createServerClient };
});

vi.mock('@supabase/ssr', () => ({ createServerClient }));

import {
  getProtectedRedirectParams,
  hasAuthCookie,
  markPrivate,
  updateSupabaseSession,
} from './middleware';

describe('protected-route redirect params', () => {
  it('keeps user query state but removes the flight marker from redirect', () => {
    const params = new URLSearchParams('status=upcoming&_rsc=flight123');

    expect(getProtectedRedirectParams('/bookings', params)).toEqual({
      requestedPath: '/bookings?status=upcoming',
      flightMarker: 'flight123',
    });
  });

  it('handles protected routes without a query string', () => {
    expect(getProtectedRedirectParams('/account', new URLSearchParams())).toEqual({
      requestedPath: '/account',
      flightMarker: null,
    });
  });
});

describe('markPrivate', () => {
  // Defence in depth for the CDN phase: if an edge cache rule is ever scoped slightly too
  // broadly, these headers are what stop one signed-in customer's page being handed to the
  // next visitor.
  it('marks a response uncacheable by shared caches and varying on Cookie', () => {
    const res = markPrivate(new Response(null, { status: 200 }));
    expect(res.headers.get('Cache-Control')).toBe('private, no-store, max-age=0, must-revalidate');
    expect(res.headers.get('CDN-Cache-Control')).toBe('private, no-store');
    expect(res.headers.get('Vary')).toBe('Cookie');
  });

  it('appends Vary rather than replacing existing values', () => {
    // Next emits Vary: RSC, Next-Router-State-Tree, ... — clobbering those risks
    // router-cache correctness.
    const res = markPrivate(new Response(null, { headers: { Vary: 'RSC' } }));
    expect(res.headers.get('Vary')).toContain('RSC');
    expect(res.headers.get('Vary')).toContain('Cookie');
  });

  it('overrides a cacheable value already present', () => {
    const res = markPrivate(new Response(null, { headers: { 'Cache-Control': 's-maxage=31536000' } }));
    expect(res.headers.get('Cache-Control')).toContain('no-store');
  });
});

describe('hasAuthCookie', () => {
  it('matches the configured cookie name and numeric chunks', () => {
    expect(hasAuthCookie([{ name: 'sb-customer-auth', value: 'tok' }], 'sb-customer-auth')).toBe(true);
    expect(hasAuthCookie([{ name: 'sb-customer-auth.0', value: 'tok' }], 'sb-customer-auth')).toBe(true);
    expect(hasAuthCookie([{ name: 'sb-provider-auth', value: 'tok' }], 'sb-customer-auth')).toBe(false);
    expect(hasAuthCookie([{ name: 'sb-customer-auth-code-verifier', value: 'x' }], 'sb-customer-auth')).toBe(false);
    expect(hasAuthCookie([{ name: 'sb-customer-auth', value: '' }], 'sb-customer-auth')).toBe(false);
  });

  it('matches both sb-<app>-auth and default sb-*-auth-token formats when app id is unset', () => {
    expect(hasAuthCookie([{ name: 'sb-customer-auth', value: 'tok' }], undefined)).toBe(true);
    expect(hasAuthCookie([{ name: 'sb-customer-auth.1', value: 'tok' }], undefined)).toBe(true);
    expect(hasAuthCookie([{ name: 'sb-projref-auth-token', value: 'tok' }], undefined)).toBe(true);
    expect(hasAuthCookie([{ name: 'sb-projref-auth-token.0', value: 'tok' }], undefined)).toBe(true);
    expect(hasAuthCookie([{ name: 'sb-customer-auth-code-verifier', value: 'x' }], undefined)).toBe(false);
  });
});

describe('updateSupabaseSession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    vi.stubEnv('NEXT_PUBLIC_APP_ID', 'customer');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('makes zero Supabase calls when an anonymous visitor hits a public route', async () => {
    const req = new NextRequest('https://www.urbanassist.co.uk/services');

    const res = await updateSupabaseSession(req, { isProtectedRoute: false });

    expect(res.status).toBe(200);
    expect(createServerClient).not.toHaveBeenCalled();
    expect(getUser).not.toHaveBeenCalled();
  });

  it('redirects an anonymous visitor from a protected route without calling getUser', async () => {
    const req = new NextRequest('https://www.urbanassist.co.uk/bookings?status=upcoming&_rsc=flight1');

    const res = await updateSupabaseSession(req, { isProtectedRoute: true });

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(
      'https://www.urbanassist.co.uk/login?redirect=%2Fbookings%3Fstatus%3Dupcoming&_rsc=flight1',
    );
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(createServerClient).not.toHaveBeenCalled();
    expect(getUser).not.toHaveBeenCalled();
  });

  it('checks Supabase Auth as before when the base or chunked auth cookie is present', async () => {
    getUser.mockResolvedValueOnce({ data: { user: { id: 'cust-1' } }, error: null });
    const req = new NextRequest('https://www.urbanassist.co.uk/bookings', {
      headers: { cookie: 'sb-customer-auth.0=chunk0; sb-customer-auth.1=chunk1' },
    });

    const res = await updateSupabaseSession(req, { isProtectedRoute: true });

    expect(res.status).toBe(200);
    expect(createServerClient).toHaveBeenCalledTimes(1);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
  });
});
