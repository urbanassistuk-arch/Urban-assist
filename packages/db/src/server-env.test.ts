import { afterEach, describe, expect, it, vi } from 'vitest';
import { readServerEnv } from './server-env';

// No vi.mock('server-only') needed: vitest.config.mts aliases 'server-only' to
// test-support/server-only-stub.ts, so the real guard (which throws outside
// React Server Components) never loads under vitest. Next builds resolve the
// real package and keep the guard.

// Synthetic JWT with the well-known supabase-demo iss claim — built at runtime
// so no JWT-shaped literal sits in source (see .gitleaks.toml:29; the plaintext
// 'supabase-demo' on the iss line below is what the allowlist matches).
function demoServiceKey(): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ iss: 'supabase-demo', role: 'service_role', exp: 1983812996 })}.sig`;
}

function prodServiceKey(): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ iss: 'https://x.supabase.co/auth/v1', role: 'service_role', exp: 1983812996 })}.sig`;
}

describe('readServerEnv supabase-demo guard', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('rejects the demo service_role key against a hosted URL', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', demoServiceKey());
    expect(() => readServerEnv()).toThrow(/supabase-demo key.*not local/);
  });

  it('accepts the demo service_role key against the local stack', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', demoServiceKey());
    expect(readServerEnv().url).toBe('http://127.0.0.1:54321');
  });

  it('accepts a non-demo key against a hosted URL', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', prodServiceKey());
    expect(readServerEnv().url).toBe('https://x.supabase.co');
  });
});
