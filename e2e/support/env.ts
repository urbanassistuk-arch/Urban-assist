import { readFileSync } from 'node:fs';

// Local-stack connection details, resolved exactly like the vitest db suites do.
// localSupabaseUrl() throws on any non-local host, which doubles as the hard
// guard required by the testing plan: these E2E fixtures must never touch the
// remote project.
import { localSupabaseEnv, localSupabaseUrl } from '../../test-support/local-supabase';

export function supabaseConfig() {
  return {
    url: localSupabaseUrl(),
    anonKey: localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    serviceKey: localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY'),
  };
}

/** Reads NEXT_PUBLIC_* overrides from apps/<app>/.env.local when present. */
export function appPort(app: 'customer' | 'provider' | 'admin', fallback: number): number {
  try {
    const raw = readFileSync(`apps/${app}/.env.local`, 'utf8');
    const port = raw.match(/^PORT=(\d+)$/m)?.[1];
    if (port) return Number(port);
  } catch {
    // no .env.local — fall through to convention
  }
  return fallback;
}

/**
 * Preview override for the attack harness (`pnpm attack`): point these at a
 * deployed preview to probe it instead of the local stack. Supabase-backed
 * probes (3, 7) still require local keys and skip without them.
 */
function appUrl(app: 'customer' | 'provider' | 'admin', fallback: number): string {
  const override = process.env[`${app.toUpperCase()}_URL`];
  if (override) return override.replace(/\/$/, '');
  return `http://127.0.0.1:${appPort(app, fallback)}`;
}

export const APP_URLS = {
  customer: appUrl('customer', 3000),
  provider: appUrl('provider', 3001),
  admin: appUrl('admin', 3002),
};

// Seed fixtures from supabase/seed.sql. Local only — never reused against any
// shared environment.
export const SEED = {
  provider: {
    id: 'a0000000-0000-4000-8000-000000000001',
    phoneE164: '+447700900001',
    phoneNational: '7700900001',
  },
  customer: {
    id: 'a0000000-0000-4000-8000-000000000003',
    phoneE164: '+447700900003',
    phoneNational: '7700900003',
  },
  secondProviderId: 'a0000000-0000-4000-8000-000000000002',
  addressId: 'c1000000-0000-4000-8000-000000000001',
} as const;

export const TEST_OTP = '123456';
