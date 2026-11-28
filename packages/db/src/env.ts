// Shared env helpers — reads stay lazy so importing this module remains safe
// during builds that do not execute Supabase code.
//
// Client-safe by design: only NEXT_PUBLIC_* reads live here (used by
// getSupabaseBrowser). The service-role read lives in ./server-env, which
// carries `import 'server-only'` — merging them would ship the guard into the
// browser bundle and break every client component.
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function readPublicEnv() {
  const url = required('NEXT_PUBLIC_SUPABASE_URL', process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anon = required(
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  return { url, anon };
}

// NOTE: readServerEnv moved to ./server-env (server-only guarded). Do not add
// a SUPABASE_SERVICE_ROLE_KEY read here — security-lint check 4 requires every
// non-test file under apps/packages reading that key to contain
// `import 'server-only'`, and this module is imported by browser clients.

// Per-app auth cookie name so the three apps don't share one session on a
// common host (localhost ignores port — a provider login would otherwise be
// seen by the customer app). Returns undefined when NEXT_PUBLIC_APP_ID is
// unset so @supabase/ssr keeps its default cookie name.
export function authCookieName(): string | undefined {
  const appId = process.env.NEXT_PUBLIC_APP_ID;
  return appId ? `sb-${appId}-auth` : undefined;
}

const GENERIC_AUTH_COOKIE_RE = /^sb-[a-z0-9_-]+-auth(?:-token)?(?:\.\d+)?$/i;

/**
 * Checks for a non-empty Supabase session cookie (base or chunked `.0`, `.1`)
 * without parsing JWTs. Avoids instantiating Supabase Auth on anonymous hits.
 */
export function hasAuthCookie(
  cookies: ReadonlyArray<{ name: string; value?: string }>,
  cookieName: string | undefined,
): boolean {
  const present = cookies.filter((c) => c.value === undefined || c.value.length > 0);
  if (cookieName) {
    const chunkPrefix = `${cookieName}.`;
    return present.some(
      (c) =>
        c.name === cookieName ||
        (c.name.startsWith(chunkPrefix) && /^\d+$/.test(c.name.slice(chunkPrefix.length))),
    );
  }
  return present.some((c) => GENERIC_AUTH_COOKIE_RE.test(c.name));
}
