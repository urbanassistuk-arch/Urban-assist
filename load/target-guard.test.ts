import { describe, expect, it } from 'vitest';
import {
  assertLoadTarget,
  forbiddenHosts,
  PRODUCTION_SUPABASE_HOST,
} from './target-guard.mjs';

// The guard is the only thing standing between a load run and the production
// host (same failure mode as Phase 0a, with traffic behind it). Every rejection
// path is pinned so refactors cannot silently loosen it.

describe('assertLoadTarget', () => {
  it('requires an explicit origin — no default exists', () => {
    expect(() => assertLoadTarget(undefined, { env: { LOAD_ALLOWED_HOSTS: '' } })).toThrow(
      /LOAD_TARGET_ORIGIN is required/,
    );
    expect(() => assertLoadTarget('', { env: {} })).toThrow(/LOAD_TARGET_ORIGIN is required/);
  });

  it('rejects non-URLs and non-http(s) protocols', () => {
    const env = { LOAD_ALLOWED_HOSTS: 'example.com' };
    expect(() => assertLoadTarget('not a url', { env })).toThrow(/not a valid URL/);
    expect(() => assertLoadTarget('ftp://example.com', { env })).toThrow(/must be http\(s\)/);
  });

  it('always allows localhost in both flavors', () => {
    for (const origin of ['http://localhost:3000', 'http://127.0.0.1:3000']) {
      expect(assertLoadTarget(origin, { env: {} }).host).toBeTruthy();
    }
  });

  it('refuses remote hosts that are not allowlisted', () => {
    expect(() =>
      assertLoadTarget('https://staging.example.app', { env: { LOAD_ALLOWED_HOSTS: '' } }),
    ).toThrow(/Refusing remote host staging\.example\.app/);
  });

  it('allows a remote host listed in LOAD_ALLOWED_HOSTS', () => {
    const res = assertLoadTarget('https://staging.example.app', {
      env: { LOAD_ALLOWED_HOSTS: 'staging.example.app' },
    });
    expect(res).toEqual({ origin: 'https://staging.example.app', host: 'staging.example.app' });
  });

  it('matches allowlist entries exactly, not by suffix', () => {
    expect(() =>
      assertLoadTarget('https://evil-staging.example.app', {
        env: { LOAD_ALLOWED_HOSTS: 'staging.example.app' },
      }),
    ).toThrow(/Refusing remote host/);
  });

  it(`never targets the production Supabase host (${PRODUCTION_SUPABASE_HOST})`, () => {
    expect(() =>
      assertLoadTarget(`https://${PRODUCTION_SUPABASE_HOST}`, { env: {} }),
    ).toThrow(/production host or explicitly forbidden/);
  });

  it('rejects the production host even if someone allowlists it', () => {
    expect(() =>
      assertLoadTarget(`https://${PRODUCTION_SUPABASE_HOST}`, {
        env: { LOAD_ALLOWED_HOSTS: PRODUCTION_SUPABASE_HOST },
      }),
    ).toThrow(/LOAD_ALLOWED_HOSTS itself contains the production/);
  });

  it('rejects hosts derived from apps/customer/.env even when allowlisted', () => {
    // forbiddenHosts() reads the real repo files; whatever they point at must
    // win over the allowlist.
    const derived = [...forbiddenHosts({ LOAD_FORBIDDEN_HOSTS: '' })];
    const remote = derived.find((h) => !h.includes(PRODUCTION_SUPABASE_HOST));
    if (!remote) return; // no env files present in this checkout

    expect(() =>
      assertLoadTarget(`https://${remote}`, {
        env: { LOAD_ALLOWED_HOSTS: remote },
      }),
    ).toThrow(/production host or explicitly forbidden/);
  });

  it('honours extraForbiddenHosts from callers', () => {
    expect(() =>
      assertLoadTarget('https://canary.example.app', {
        extraForbiddenHosts: ['canary.example.app'],
        env: { LOAD_ALLOWED_HOSTS: 'canary.example.app' },
      }),
    ).toThrow(/explicitly forbidden/);
  });
});
