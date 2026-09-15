// Single source of truth for cross-app origin URLs.
//
// Every value comes from the environment — no URL literals at call sites.
// Note: Next.js Webpack/Turbopack inlines process.env.NEXT_PUBLIC_* at build
// time via static AST replacement. Dynamic property access like
// process.env[name] fails in client bundles because process.env is not a real
// object in the browser. We must reference each static variable directly.

function clean(raw: string | undefined, name: string, devFallback: string): string {
  const val = (raw ?? '').trim();
  if (val) return val.replace(/\/$/, '');
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`[site-url] ${name} is not set`);
  }
  return devFallback;
}

/** Customer app origin. Production: https://www.urbanassist.co.uk. */
export function customerAppUrl(): string {
  return clean(process.env.NEXT_PUBLIC_APP_URL, 'NEXT_PUBLIC_APP_URL', 'http://localhost:3000');
}

/** Provider app origin. Production: https://provider.urbanassist.co.uk. */
export function providerAppUrl(): string {
  return clean(
    process.env.NEXT_PUBLIC_PROVIDER_APP_URL,
    'NEXT_PUBLIC_PROVIDER_APP_URL',
    'http://localhost:3001',
  );
}

/** Admin app origin. Production: https://admin.urbanassist.co.uk. */
export function adminAppUrl(): string {
  return clean(process.env.NEXT_PUBLIC_ADMIN_APP_URL, 'NEXT_PUBLIC_ADMIN_APP_URL', 'http://localhost:3002');
}
