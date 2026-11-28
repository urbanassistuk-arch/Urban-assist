import { describe, expect, it } from 'vitest';
import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from '@supabase/supabase-js';
import { getRouteUser } from './route-auth';

const db = (user: unknown, error: unknown = null) => ({
  auth: { getUser: async () => ({ data: { user }, error }) as any },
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
