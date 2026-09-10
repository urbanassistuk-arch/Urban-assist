import { readFileSync } from 'node:fs';

// Target guard for load runs — the Phase-5 analogue of the DB suites' local-only
// guard. Load testing amplifies every mistake, so the target host is asserted
// BEFORE any socket opens and the failure mode is a loud throw, never a skip.
//
// Rules (from docs/PLAN-testing-2026-08-25.md, Phase 5):
//   1. LOAD_TARGET_ORIGIN is required; there is NO default.
//   2. Local hosts are always allowed.
//   3. Any remote host must be explicitly allowlisted via LOAD_ALLOWED_HOSTS
//      (comma-separated exact hostnames) — provisioning a staging project is
//      what puts its hostname on that list, nothing else does.
//   4. The production Supabase host and any explicitly forbidden hosts are
//      rejected even if someone allowlists them.

export const PRODUCTION_SUPABASE_HOST = 'xouanfmyieodnqmmkuxi.supabase.co';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function parseList(value) {
  return (value ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Hostnames this repo must never generate load against: the known production
 * Supabase project, LOAD_FORBIDDEN_HOSTS, and whatever host the customer app's
 * env files point at (they hold the live project).
 */
export function forbiddenHosts(env = process.env) {
  const hosts = new Set([PRODUCTION_SUPABASE_HOST, ...parseList(env.LOAD_FORBIDDEN_HOSTS)]);

  for (const file of ['apps/customer/.env', 'apps/customer/.env.local']) {
    try {
      const raw = readFileSync(file, 'utf8');
      const url = raw.match(/^NEXT_PUBLIC_SUPABASE_URL=(.*)$/m)?.[1]?.trim();
      if (!url) continue;
      const host = new URL(url).hostname.toLowerCase();
      // Local backends must never poison the forbidden set: rule 2 says local
      // hosts are always allowed, and a checkout aimed at the local stack
      // would otherwise forbid localhost load runs entirely.
      if (LOCAL_HOSTS.has(host)) continue;
      hosts.add(host);
    } catch {
      /* file absent - fine */
    }
  }

  return hosts;
}

/**
 * Validates a load-test origin. Throws with an actionable message on every
 * rejection; returns { origin, host } when safe.
 *
 * `env` is injectable for tests; defaults to process.env.
 */
export function assertLoadTarget(rawOrigin, { allowedHosts = [], extraForbiddenHosts = [], env } = {}) {
  const envAllowed = parseList((env ?? process.env).LOAD_ALLOWED_HOSTS);
  const allowed = [...allowedHosts, ...envAllowed].map((h) => String(h).toLowerCase());
  const forbiddenSources = env ?? process.env;

  if (!rawOrigin || typeof rawOrigin !== 'string') {
    throw new Error(
      '[load] LOAD_TARGET_ORIGIN is required. There is deliberately no default: ' +
        'set it to your local server or the staging app origin.',
    );
  }

  let url;
  try {
    url = new URL(rawOrigin);
  } catch {
    throw new Error(`[load] LOAD_TARGET_ORIGIN is not a valid URL: ${rawOrigin}`);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`[load] LOAD_TARGET_ORIGIN must be http(s), got ${url.protocol}`);
  }

  const host = url.hostname.toLowerCase();
  const forbidden = new Set([
    ...forbiddenHosts(forbiddenSources),
    ...extraForbiddenHosts.map((h) => String(h).toLowerCase()),
  ]);

  if (allowed.includes(PRODUCTION_SUPABASE_HOST)) {
    throw new Error(
      '[load] LOAD_ALLOWED_HOSTS itself contains the production Supabase host — fix the config.',
    );
  }

  if (forbidden.has(host)) {
    throw new Error(
      `[load] Refusing to load-test ${host}: it is the production host or explicitly ` +
        'forbidden. Provision staging (see load/README.md) and use ITS origin.',
    );
  }

  if (!LOCAL_HOSTS.has(host) && !allowed.includes(host)) {
    throw new Error(
      `[load] Refusing remote host ${host} — not in LOAD_ALLOWED_HOSTS ` +
        `(${allowed.join(', ') || 'empty'}). Add the staging app hostname there once it ` +
        'exists; localhost needs no entry.',
    );
  }

  return { origin: url.origin, host };
}
