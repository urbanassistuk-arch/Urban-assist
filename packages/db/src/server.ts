// Server-side Supabase clients.
//
// Use getSupabaseServer() in Next.js Server Components, Server Actions, and
// API Route Handlers — it reads the auth cookie automatically from next/headers.
//
// Use createServer(cookieStore) when you need to pass a custom cookie store
// (e.g. middleware).
//
// Use createServiceRole() for trusted server-only code that bypasses RLS
// (webhooks, matching engine, admin actions).

// Build-time guard: importing this module from a 'use client' component fails
// the build instead of shipping the service key to the browser.
import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { authCookieName, readPublicEnv } from './env';
import { readServerEnv } from './server-env';
import { cache } from 'react';

type CookieStore = {
  get: (name: string) => { value: string } | undefined;
  set?: (name: string, value: string, options: any) => void;
  remove?: (name: string, options: any) => void;
};

/**
 * Creates a Supabase client bound to the current request's auth cookie.
 * Reads cookies from a caller-supplied cookie store (e.g., from `next/headers`
 * in middleware or custom logic).
 */
export function createServer(cookies: CookieStore) {
  const { url, anon } = readPublicEnv();
  const name = authCookieName();
  // httpOnly is deliberately NOT set: getSupabaseBrowser (realtime, uploads,
  // signOut) reads this cookie client-side. maxAge is not set either: @supabase/ssr
  // overwrites it with its own default (cookies.js: maxAge: DEFAULT_COOKIE_OPTIONS.maxAge),
  // so session lifetime is the refresh-token TTL configured on the hosted project.
  // Secure follows the app's own scheme, not NODE_ENV: a production build served
  // over http://127.0.0.1 (CI e2e, `pnpm attack`) would otherwise never get its
  // cookie back from an API request context.
  const cookieOptions = {
    ...(name ? { name } : {}),
    sameSite: 'lax' as const,
    secure: (process.env.NEXT_PUBLIC_APP_URL ?? '').startsWith('https://'),
  };
  return createServerClient(url, anon, {
    cookieOptions,
    cookies: {
      get(name: string) {
        return cookies.get(name)?.value;
      },
      set(name: string, value: string, options: any) {
        try {
          cookies.set?.(name, value, options);
        } catch {
          // Server components can't set cookies — ignore.
        }
      },
      remove(name: string, options: any) {
        try {
          cookies.set?.(name, '', { ...options, maxAge: 0 });
        } catch {
          /* noop */
        }
      },
    },
  });
}

/**
 * Convenience wrapper for Next.js Server Components, Server Actions, and
 * Route Handlers. Reads cookies automatically from `next/headers`.
 *
 * Drop-in replacement for the per-app `lib/supabase-server.ts` helper.
 *
 * @example
 * import { getSupabaseServer } from '@urban-assist/db/server';
 * const db = await getSupabaseServer();
 * const { data: { user } } = await db.auth.getUser();
 */
// Async since Next 15: cookies() returns a Promise. cache() memoises the
// promise per request, so concurrent callers share one cookie read.
export const getSupabaseServer = cache(async () => {
  // Dynamically import cookies() so this file stays importable in non-Next
  // environments (e.g., edge functions, tests) — the error only surfaces at
  // call time if the Next.js runtime isn't present.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { cookies } = require('next/headers') as typeof import('next/headers');
  const store = await cookies();
  const client = createServer({
    get: (name: string) => store.get(name),
    set: (name: string, value: string, options: any) => {
      try { store.set({ name, value, ...options }); } catch { /* noop */ }
    },
    remove: (name: string, options: any) => {
      try { store.set({ name, value: '', ...options, maxAge: 0 }); } catch { /* noop */ }
    },
  });
  // Layouts and pages each call auth.getUser(); the client is request-scoped
  // (cache() above), so memoising here collapses them into one auth round-trip
  // per request without touching any call site.
  const realGetUser = client.auth.getUser.bind(client.auth);
  let memo: ReturnType<typeof realGetUser> | undefined;
  client.auth.getUser = ((jwt?: string) =>
    jwt ? realGetUser(jwt) : (memo ??= realGetUser())) as typeof client.auth.getUser;
  return client;
});

type ServerClientOptions = {
  /** Abort slow best-effort queries (e.g. cached public pages) so fallbacks trigger fast. */
  timeoutMs?: number;
};

function timeoutFetchOptions(opts?: ServerClientOptions): { global?: { fetch: typeof fetch } } {
  const timeoutMs = opts?.timeoutMs;
  if (!timeoutMs) return {};
  return {
    global: {
      fetch: (input, init) => {
        const timeoutSignal = AbortSignal.timeout(timeoutMs);
        const signal = init?.signal
          ? AbortSignal.any([init.signal, timeoutSignal])
          : timeoutSignal;
        return fetch(input, { ...init, signal });
      },
    },
  };
}

/**
 * Cookie-less anonymous client for public data. Safe inside `unstable_cache`
 * (which forbids cookies()); sees exactly what a logged-out visitor sees.
 */
  export function createAnonServer(opts?: ServerClientOptions) {
    const { url, anon } = readPublicEnv();
    return createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...timeoutFetchOptions(opts),
    });
  }

  /**
   * Creates a Supabase admin client that bypasses RLS.
   * Only use inside trusted server code (webhooks, matching engine, admin actions).
   */
    export function createServiceRole(opts?: ServerClientOptions) {
      const { url, service } = readServerEnv();
      return createClient(url, service, {
        auth: { persistSession: false, autoRefreshToken: false },
        ...timeoutFetchOptions(opts),
      });
    }

