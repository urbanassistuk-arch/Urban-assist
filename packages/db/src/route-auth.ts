// Route Handler auth gate. Pure (takes the client) so route unit tests that mock
// '@urban-assist/db/server' keep working with this real implementation on top.
import { isAuthRetryableFetchError, type User } from '@supabase/supabase-js';

export type AppRole = 'customer' | 'provider' | 'admin';

type AuthGetUser = {
  auth: {
    getUser: () => Promise<{ data: { user: User | null }; error?: { status?: number } | null }>;
  };
};

type ProfileQueryBuilder = {
  select: (columns: 'role') => {
    eq: (column: 'id', value: string) => {
      maybeSingle: () => PromiseLike<{
        data: { role?: string | null } | null;
        error?: unknown;
      }>;
    };
  };
};

// Keep the public parameter type shallow (returning `unknown` from `from`) so
// passing a real `SupabaseClient<Database>` doesn't trigger TS2589 on deep
// PostgREST filter generics across apps while still requiring a `.from` client.
type AuthAndProfileDb = AuthGetUser & {
  from: (table: 'profiles') => unknown;
};

/**
 * Resolves the signed-in user for an API route.
 *
 * Signed out → `401`. Auth unreachable (fetch failed, GoTrue 5xx) → `503` + Retry-After.
 * The distinction matters to clients: book-flow redirects to /login on 401 and the
 * provider outbox halts on 401, but both retry on 5xx. Under load (stress run
 * 2026-11-28) getUser()'s fetch failed inside Node and every route answered 401,
 * i.e. a capacity problem looked like a mass logout.
 */
export async function getRouteUser(db: AuthGetUser) {
  const { data, error } = await db.auth.getUser();
  if (data?.user) return { user: data.user, denied: null } as const;
  const unavailable =
    !!error && (isAuthRetryableFetchError(error) || (error.status ?? 0) >= 500);
  const denied = unavailable
    ? Response.json({ error: 'auth_unavailable' }, { status: 503, headers: { 'Retry-After': '2' } })
    : Response.json({ error: 'unauthorized' }, { status: 401 });
  return { user: null, denied } as const;
}

/**
 * Resolves the signed-in user and enforces their `profiles.role`.
 *
 * Signed out → `401`. Auth or profile DB check unreachable → `503` + Retry-After.
 * Missing profile or wrong role → `403 { error: 'forbidden' }`.
 */
export async function getRouteRole(db: AuthAndProfileDb, expectedRole: AppRole) {
  const { user, denied } = await getRouteUser(db);
  if (!user) return { user: null, denied } as const;

  const { data, error } = await (db.from('profiles') as ProfileQueryBuilder)
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    return {
      user: null,
      denied: Response.json(
        { error: 'auth_unavailable' },
        { status: 503, headers: { 'Retry-After': '2' } },
      ),
    } as const;
  }

  if (!data || data.role !== expectedRole) {
    return {
      user: null,
      denied: Response.json({ error: 'forbidden' }, { status: 403 }),
    } as const;
  }

  return { user, denied: null } as const;
}
