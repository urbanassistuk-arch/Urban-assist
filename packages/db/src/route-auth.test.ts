import { describe, expect, it } from 'vitest';
import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from '@supabase/supabase-js';
import { getRouteRole, getRouteUser } from './route-auth';

const db = (
  user: unknown,
  error: unknown = null,
  profile: { data: { role?: string | null } | null; error?: unknown } = { data: { role: 'provider' }, error: null },
) => ({
  auth: { getUser: async () => ({ data: { user }, error }) as any },
  from: () => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => profile,
      }),
    }),
  }),
});

describe('getRouteUser', () => {
  it('returns the user when signed in', async () => {
    const r = await getRouteUser(db({ id: 'u1' }));
    expect(r.user).toEqual({ id: 'u1' });
    expect(r.denied).toBeNull();
  });

  it('401 when there is no session', async () => {
    const r = await getRouteUser(db(null, new AuthSessionMissingError()));
    expect(r.denied?.status).toBe(401);
    expect(await r.denied?.json()).toEqual({ error: 'unauthorized' });
  });

  it('401 when the token is rejected (4xx)', async () => {
    const r = await getRouteUser(db(null, new AuthApiError('invalid JWT', 403, 'bad_jwt')));
    expect(r.denied?.status).toBe(401);
  });

  it('503 + Retry-After when the auth fetch fails', async () => {
    const r = await getRouteUser(db(null, new AuthRetryableFetchError('fetch failed', 0)));
    expect(r.denied?.status).toBe(503);
    expect(r.denied?.headers.get('Retry-After')).toBe('2');
    expect(await r.denied?.json()).toEqual({ error: 'auth_unavailable' });
  });

  it('503 when GoTrue answers 5xx', async () => {
    const r = await getRouteUser(db(null, new AuthApiError('boom', 500, 'unexpected_failure')));
    expect(r.denied?.status).toBe(503);
  });

  it('401 when a mock returns no error field at all', async () => {
    const r = await getRouteUser({ auth: { getUser: async () => ({ data: { user: null } }) } });
    expect(r.denied?.status).toBe(401);
  });
});

describe('getRouteRole', () => {
  it('returns the user when signed in with the expected role', async () => {
    const r = await getRouteRole(db({ id: 'u1' }, null, { data: { role: 'provider' }, error: null }), 'provider');
    expect(r.user).toEqual({ id: 'u1' });
    expect(r.denied).toBeNull();
  });

  it('401 when signed out', async () => {
    const r = await getRouteRole(db(null, new AuthSessionMissingError()), 'provider');
    expect(r.denied?.status).toBe(401);
  });

  it('403 when a customer session hits a provider route', async () => {
    const r = await getRouteRole(db({ id: 'u1' }, null, { data: { role: 'customer' }, error: null }), 'provider');
    expect(r.user).toBeNull();
    expect(r.denied?.status).toBe(403);
    await expect(r.denied?.json()).resolves.toEqual({ error: 'forbidden' });
  });

  it('403 when no profile row exists', async () => {
    const r = await getRouteRole(db({ id: 'u1' }, null, { data: null, error: null }), 'customer');
    expect(r.denied?.status).toBe(403);
    await expect(r.denied?.json()).resolves.toEqual({ error: 'forbidden' });
  });

  it('503 when the profile role lookup errors', async () => {
    const r = await getRouteRole(db({ id: 'u1' }, null, { data: null, error: { message: 'db down' } }), 'provider');
    expect(r.denied?.status).toBe(503);
    expect(r.denied?.headers.get('Retry-After')).toBe('2');
    await expect(r.denied?.json()).resolves.toEqual({ error: 'auth_unavailable' });
  });
});
