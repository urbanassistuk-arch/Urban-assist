// Single source of truth for cross-app origin URLs.
//
// Every value comes from the environment — no URL literals at call sites.
// The localhost defaults below apply to development and test only: a
// production build with a missing variable throws instead of silently baking
// localhost into shipped HTML (which is how the customer footer ended up
// linking to http://localhost:3001 in prod).
function origin(
  envName:
    | 'NEXT_PUBLIC_APP_URL'
    | 'NEXT_PUBLIC_PROVIDER_APP_URL'
    | 'NEXT_PUBLIC_ADMIN_APP_URL',
  devFallback: string,
): string {
  const raw = (process.env[envName] ?? '').trim();
  if (raw) return raw.replace(/\/$/, '');
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`[site-url] ${envName} is not set`);
  }
  return devFallback;
}

/** Customer app origin. Production: https://www.urbanassist.co.uk. */
export function customerAppUrl(): string {
  return origin('NEXT_PUBLIC_APP_URL', 'http://localhost:3000');
}

/** Provider app origin. Production: https://provider.urbanassist.co.uk. */
export function providerAppUrl(): string {
  return origin('NEXT_PUBLIC_PROVIDER_APP_URL', 'http://localhost:3001');
}

/** Admin app origin. Production: https://admin.urbanassist.co.uk. */
export function adminAppUrl(): string {
  return origin('NEXT_PUBLIC_ADMIN_APP_URL', 'http://localhost:3002');
}
