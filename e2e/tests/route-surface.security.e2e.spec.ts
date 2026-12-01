import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { APP_URLS } from '../support/env';

// Route-surface auth guard: enumerate the API surface instead of hardcoding it.
//
// Every `apps/<app>/app/api/**/route.ts` is discovered from disk at collection
// time, its exported verbs are detected from source (direct declarations AND
// barrel re-exports: `export { GET }`, `export { GET as GET }`,
// `export { h as GET }`), and each (route, verb) gets an unauthenticated
// probe asserting the response is never 200. Anything
// public on purpose must be declared in ALLOWLIST with the status it is
// expected to return — the allowlist is the reviewable record of the public
// surface.
//
// Explicit HEAD/OPTIONS handlers are forbidden outright (collection-time
// throw): VERBS stays the five probed verbs, so such handlers would ship
// unprobed — allowlist-or-extend-VERBS is the only sanctioned path.
//
// Properties this gives the hand-written probes in security.e2e.spec.ts cannot:
//   - a new route is covered by default; someone must justify it into the
//     allowlist with a reason.
//   - a deleted route disappears from enumeration; a stale probe is impossible
//     (and a stale allowlist entry fails the "allowlist is fresh" test below).
//
// Keep the seven hand-written probes. They assert semantics this enumeration
// cannot — IDOR, forged totals, cross-provider completion, TOTP rate limiting.
// This file only proves that something rejects an anonymous caller.
//
// New route checklist (mirrored in .github/pull_request_template.md):
//   - New apps/*/app/api/**/route.ts defaults to gated: anonymous probe must be 401/403 (429 tolerated pre-auth; 503 only for /api/cron/ with unset CRON_SECRET).
//   - If public on purpose: allowlist entry with non-empty reason, narrowest expect list, and no 200 unless anonymous 200 is genuinely intended.
//   - 404 is not a refusal: existence-hiding 404s need an explicit allowlist entry; otherwise 401/403.
//   - Scope check: permission string matches the side effect (users vs tickets vs providers vs payments); inner money gates where applicable.
//   - docs/API_MAP.md unauthenticated list + rate-limit row updated in the same PR.
//
// File-name note: playwright.security.config.ts matches
// /security\.e2e\.spec\.ts/ (substring), so this file runs under `pnpm attack`
// with no config change.

type App = 'customer' | 'provider' | 'admin';
type Verb = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const APPS: App[] = ['customer', 'provider', 'admin'];
const VERBS: Verb[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

// Fixed, non-existent id substituted for every dynamic segment ([id], [code],
// [itemId]). A valid v4 UUID on purpose: routes that validate the id before
// checking auth (isUuid gates) must fall through to the auth check, not fail
// closed on the shape. The assertion is about auth, not existence, so the row
// need not exist.
const PROBE_ID = '00000000-0000-4000-8000-000000000000';

interface AllowEntry {
  app: App;
  /** Route path as written on disk, with dynamic segments in brackets. */
  path: string;
  method: Verb;
  /** Why this route is public on purpose. An entry without one fails review. */
  reason: string;
  /** Statuses an anonymous caller may legitimately get. */
  expect: number[];
}

// The reviewable record of the public surface. Prefer narrow `expect` lists:
// every status here is a shape the test will bless on every future run.
const ALLOWLIST: AllowEntry[] = [
  // -- customer ------------------------------------------------------------
  {
    app: 'customer',
    path: '/api/stripe/webhook',
    method: 'POST',
    reason: 'Stripe signature auth, not session: no signature is a 400, not an auth challenge.',
    expect: [400],
  },
  {
    app: 'customer',
    path: '/api/voice/inbound',
    method: 'POST',
    reason: 'Twilio webhook, signature-verified over the public URL; 503 when the bridge is unconfigured.',
    expect: [403, 503],
  },
  {
    app: 'customer',
    path: '/api/auth/start',
    method: 'POST',
    reason: 'OTP start is pre-login by definition; empty body fails validation before any session exists.',
    expect: [200, 400, 403, 429, 503],
  },
  {
    app: 'customer',
    path: '/api/auth/wrong-app',
    method: 'POST',
    reason: 'POST sign-out helper that clears the wrong-app session and 303-redirects to /login; GET is rejected (405).',
    expect: [200, 302, 303, 307, 308],
  },
  {
    app: 'customer',
    path: '/api/csp-report',
    method: 'POST',
    reason: 'Browsers post violation reports unauthenticated; nothing is persisted, 204 (or 429 on burst rate limit).',
    expect: [200, 204, 429],
  },
  {
    app: 'customer',
    path: '/api/monitoring',
    method: 'POST',
    reason:
      'Sentry tunnel for browsers (ad blockers kill direct posts). Rate-limited and pinned to our DSN; every rejection mode is still a refusal.',
    expect: [200, 204, 400, 403, 413, 429, 502, 503],
  },
  {
    app: 'customer',
    path: '/api/postcode/[code]',
    method: 'GET',
    reason:
      'Public coverage lookup — owner confirmed this stays public. Risk: anonymous validity oracle + provider-footprint probe, bounded by 60/15m/IP rate limit; fail-open covered-check is intentional while the coverage gate is non-blocking.',
    expect: [200, 404, 429],
  },
  {
    app: 'customer',
    path: '/api/platform-status',
    method: 'GET',
    reason:
      'Polled by <AppStatus /> on every tab, signed-out included: a maintenance notice must reach visitors before login. Payload is only {maintenance flag, message, minBuildTime} from platform settings (30s cached); no session, no PII.',
    expect: [200],
  },
  {
    app: 'customer',
    path: '/api/revalidate',
    method: 'POST',
    reason:
      'Admin-to-customer cache invalidation, Bearer REVALIDATE_SECRET (not a session). Fails closed: 401 on a wrong/missing bearer, 503 when the secret is unset (CI e2e does not set it).',
    expect: [401, 503],
  },
  // -- provider ------------------------------------------------------------
  {
    app: 'provider',
    path: '/api/auth/start',
    method: 'POST',
    reason: 'OTP start is pre-login by definition; empty body fails validation before any session exists.',
    expect: [200, 400, 403, 429, 503],
  },
  {
    app: 'provider',
    path: '/api/auth/wrong-app',
    method: 'POST',
    reason: 'POST sign-out helper that clears the wrong-app session and 303-redirects to /login; GET is rejected (405).',
    expect: [200, 302, 303, 307, 308],
  },
  {
    app: 'provider',
    path: '/api/health',
    method: 'GET',
    reason: 'Connectivity probe (lib/reachability.ts) used to tell weak signal from offline; static {"status":"ok"}, no DB, no session, no PII.',
    expect: [200],
  },
  {
    app: 'provider',
    path: '/api/platform-status',
    method: 'GET',
    reason:
      'Polled by <AppStatus /> on every tab including /login, so a maintenance notice reaches signed-out providers. Payload is only {maintenance flag, message, minBuildTime} from platform settings (30s cached); no session, no PII.',
    expect: [200],
  },
  {
    app: 'provider',
    path: '/api/csp-report',
    method: 'POST',
    reason: 'Browsers post violation reports unauthenticated; nothing is persisted, 204 (or 429 on burst rate limit).',
    expect: [200, 204, 429],
  },
  {
    app: 'provider',
    path: '/api/monitoring',
    method: 'POST',
    reason:
      'Sentry tunnel for browsers (ad blockers kill direct posts). Rate-limited and pinned to our DSN; every rejection mode is still a refusal.',
    expect: [200, 204, 400, 403, 413, 429, 502, 503],
  },
  {
    app: 'provider',
    path: '/api/register',
    method: 'POST',
    reason:
      'Signup completion after phone OTP; requires the OTP session, so an anonymous caller gets 401. Listed to pin that the session gate holds.',
    expect: [200, 400, 401, 403, 429, 503],
  },
  // -- admin ---------------------------------------------------------------
  {
    app: 'admin',
    path: '/api/auth/login',
    method: 'POST',
    reason: 'Password login is pre-session by definition; empty body fails validation.',
    expect: [200, 400, 401, 403, 429, 500],
  },
  {
    app: 'admin',
    path: '/api/auth/logout',
    method: 'POST',
    reason: 'Logout signs out unconditionally and redirects to /login; probes do not follow redirects, so the 307 itself is asserted.',
    expect: [200, 302, 307, 308],
  },
  {
    app: 'admin',
    path: '/api/auth/mfa/verify',
    method: 'POST',
    reason: 'TOTP verify is pre-aal2 by definition; empty body fails the code schema before the session check.',
    expect: [400, 401, 403, 429],
  },
  {
    app: 'admin',
    path: '/api/auth/password',
    method: 'POST',
    reason:
      'Self-serve password change behind the full admin+aal2 gate; the gate runs before body parsing, so anonymous callers get 401.',
    expect: [400, 401, 403],
  },
  {
    app: 'admin',
    path: '/api/csp-report',
    method: 'POST',
    reason: 'Browsers post violation reports unauthenticated; nothing is persisted, 204 (or 429 on burst rate limit).',
    expect: [200, 204, 429],
  },
  {
    app: 'admin',
    path: '/api/monitoring',
    method: 'POST',
    reason:
      'Sentry tunnel for browsers (ad blockers kill direct posts). Rate-limited and pinned to our DSN; every rejection mode is still a refusal.',
    expect: [200, 204, 400, 403, 413, 429, 502, 503],
  },
];

// admin /api/cron/* deliberately has NO allowlist entry: it requires a
// CRON_SECRET bearer and answers 401 without one, which is exactly the shape
// every non-public route should have. 503 is additionally tolerated for cron
// paths because an unconfigured secret (e.g. a bare CI env) fails closed
// before the bearer check — still a refusal, never a grant.

interface SurfaceEntry {
  app: App;
  /** Route path as written on disk, with dynamic segments in brackets. */
  routePath: string;
  /** Concrete URL path with dynamic segments substituted. */
  urlPath: string;
  /** Absolute path of the route.ts file (asserted to exist per probe). */
  file: string;
  verbs: Verb[];
}

function findRepoRoot(): string {
  let dir = process.cwd();
  for (;;) {
    if (existsSync(path.join(dir, 'apps', 'customer', 'app', 'api'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error(`[route-surface] cannot locate repo root from ${process.cwd()}`);
    }
    dir = parent;
  }
}

function walkRouteFiles(apiDir: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, name.name);
      // readdirSync with withFileTypes returns Dirent objects, not strings.
      const entry = name as unknown as { name: string; isDirectory(): boolean };
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'route.ts') out.push(full);
    }
  };
  walk(apiDir);
  return out.sort();
}

const VERB_RE = /export\s+(?:(?:async\s+)?function|const|let|var)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;
const BARREL_RE = /export\s*\{([^}]*)\}/g;
// Direct HEAD/OPTIONS declarations only — barrel re-exports of HEAD/OPTIONS
// are filtered by the VERBS check in detectVerbs, same as before.
const HEAD_OPTIONS_FORBID_RE = /\bexport\s+(?:(?:async\s+)?function|const|let|var)\s+(HEAD|OPTIONS)\b/;

function detectVerbs(source: string): Verb[] {
  const found = new Set<Verb>();
  for (const match of source.matchAll(VERB_RE)) {
    const verb = match[1] as string;
    if ((VERBS as string[]).includes(verb)) found.add(verb as Verb);
  }
  // Barrel / re-export pass. The exported binding is the right-hand side of
  // ` as ` when present (`export { h as GET }` exports GET), else the part
  // itself. HEAD/OPTIONS stay filtered — VERBS is the five probed verbs.
  for (const match of source.matchAll(BARREL_RE)) {
    for (const part of match[1].split(',')) {
      const name = (part.split(/\s+as\s+/i).pop() ?? '').trim();
      if ((VERBS as string[]).includes(name)) found.add(name as Verb);
    }
  }
  return VERBS.filter((v) => found.has(v));
}

function enumerateSurface(): SurfaceEntry[] {
  const root = findRepoRoot();
  const entries: SurfaceEntry[] = [];
  for (const app of APPS) {
    const apiDir = path.join(root, 'apps', app, 'app', 'api');
    if (!existsSync(apiDir)) continue;
    for (const file of walkRouteFiles(apiDir)) {
      const rel = path.relative(path.join(root, 'apps', app, 'app'), file);
      const routePath = `/${rel.split(path.sep).join('/').replace(/\/route\.ts$/, '')}`;
      const urlPath = routePath.replace(/\[[^\]]+\]/g, PROBE_ID);
      const source = readFileSync(file, 'utf8');
      // Option 2: explicit HEAD/OPTIONS handlers are unprobed (VERBS is five
      // verbs on purpose), so fail loud at collection time rather than ship a
      // handler the probes never touch.
      if (HEAD_OPTIONS_FORBID_RE.test(source)) {
        throw new Error(
          `[route-surface] ${file}: explicit HEAD/OPTIONS handlers are unprobed — allowlist-or-extend-VERBS`,
        );
      }
      const verbs = detectVerbs(source);
      entries.push({ app, routePath, urlPath, file, verbs });
    }
  }
  return entries;
}

const SURFACE = enumerateSurface();

function allowLookup(entry: SurfaceEntry, method: Verb): AllowEntry | undefined {
  return ALLOWLIST.find((a) => a.app === entry.app && a.path === entry.routePath && a.method === method);
}

test.describe('route-surface auth guard', () => {
  test('surface enumeration is non-empty', () => {
    // Zero routes means root resolution broke, not that the API is safe.
    // A silent pass here would be the exact bug being fixed.
    expect(SURFACE.length).toBeGreaterThan(0);
  });

  test('every allowlist entry carries a reason', () => {
    const missing = ALLOWLIST.filter((a) => !a.reason || !a.reason.trim());
    expect(
      missing.map((a) => `${a.app} ${a.method} ${a.path}`),
      'allowlist entries without a reason fail review',
    ).toEqual([]);
  });

  test('allowlist is fresh: every entry still exists with that verb exported', () => {
    const stale: string[] = [];
    for (const a of ALLOWLIST) {
      const hit = SURFACE.find((s) => s.app === a.app && s.routePath === a.path);
      if (!hit) {
        stale.push(`${a.app} ${a.method} ${a.path} — route file gone`);
      } else if (!hit.verbs.includes(a.method)) {
        stale.push(`${a.app} ${a.method} ${a.path} — verb no longer exported`);
      }
    }
    expect(stale, 'stale allowlist entries (route deleted or verb removed — drop the entry)').toEqual([]);
  });

  for (const entry of SURFACE) {
    for (const method of entry.verbs) {
      const allowed = allowLookup(entry, method);
      const title = allowed
        ? `${entry.app} ${method} ${entry.routePath} is allowlisted (expects ${allowed.expect.join('/')})`
        : `${entry.app} ${method} ${entry.routePath} rejects an anonymous caller`;
      test(title, async ({ request }) => {
        // By construction the list comes from disk; assert it anyway so a
        // 404 can never be mistaken for a deleted route going unnoticed.
        expect(existsSync(entry.file)).toBe(true);

        const url = `${APP_URLS[entry.app]}${entry.urlPath}`;
        // maxRedirects: 0 — assert the route's own status, not whatever a
        // followed redirect lands on. A 307-preserving POST (e.g. logout)
        // would otherwise re-POST a page route and 405, tripping the
        // verb-drift tripwire below for a route whose verbs are correct.
        const res =
          method === 'GET'
            ? await request.get(url, { maxRedirects: 0 })
            : method === 'DELETE'
              ? await request.delete(url, { maxRedirects: 0 })
              : method === 'PATCH'
                ? await request.patch(url, { data: {}, maxRedirects: 0 })
                : method === 'PUT'
                  ? await request.put(url, { data: {}, maxRedirects: 0 })
                  : await request.post(url, { data: {}, maxRedirects: 0 });
        const status = res.status();

        // A 405 means the verb detector is wrong, not that the route is
        // safe. Fail loud so the detector stays honest. Source is scanned raw
        // (comments and strings deliberately not stripped): a phantom match
        // fails closed here via this 405 tripwire.
        expect(status, `${method} ${url}: 405 means verb detection drift, fix the detector`).not.toBe(405);

        if (allowed) {
          expect(
            allowed.expect,
            `${method} ${url}: allowlisted status moved — update the entry, not the assertion`,
          ).toContain(status);
          return;
        }

        // Load-bearing assertion: an unlisted route must never answer 200 to
        // a stranger, whatever else it does.
        expect(status, `${method} ${url}: unlisted route answered 200 anonymously`).not.toBe(200);
        // 404 is NOT in the default set on purpose: several routes 404 rather
        // than leak existence, but a deleted route 404s too. Routes that
        // legitimately 404 belong in the allowlist with 404 recorded
        // explicitly (e.g. /api/postcode/[code]); everything else must
        // 401/403. 429 is tolerated as a refusal (pre-auth rate limit).
        // Cron paths additionally tolerate 503 (unconfigured CRON_SECRET
        // fails closed before the bearer check).
        const accepted =
          entry.routePath.startsWith('/api/cron/') ? [401, 403, 429, 503] : [401, 403, 429];
        expect(
          accepted,
          `${method} ${url}: unlisted route must reject anonymously (got ${status}) — allowlist it with a reason or fix the route`,
        ).toContain(status);
      });
    }
  }
});
