import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const signOut = vi.fn();
const getSupabaseServer = vi.fn(async () => ({ auth: { signOut } }));

vi.mock('@urban-assist/db/server', () => ({ getSupabaseServer }));

const { GET } = await import('./route');

describe('GET /api/auth/wrong-app (provider)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_APP_ID', 'provider');
    signOut.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('skips signOut when no auth cookie is present and still redirects to login', async () => {
    const req = new NextRequest('https://provider.urbanassist.co.uk/api/auth/wrong-app?redirect=%2Fjobs');

    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(
      'https://provider.urbanassist.co.uk/login?error=wrong_app&redirect=%2Fjobs',
    );
    expect(getSupabaseServer).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('calls signOut when a chunked app auth cookie is present', async () => {
    const req = new NextRequest('https://provider.urbanassist.co.uk/api/auth/wrong-app', {
      headers: { cookie: 'sb-provider-auth.0=chunk0' },
    });

    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(getSupabaseServer).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
