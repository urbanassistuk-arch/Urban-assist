#!/usr/bin/env node
/**
 * security-lint — mechanical enforcement of the security-hardening invariants.
 *
 * Same ratchet idiom as scripts/design-lint.mjs: thresholds start at the
 * measured counts on the day the gate lands and only ratchet DOWN. Lower a
 * number when you fix violations; never raise one to make CI pass.
 *
 * Three checks:
 *  1. select-star — `.select('*')` / bare `.select()` per app. Whole-row reads
 *     bypass the profiles/chef_bookings column grants when they run under the
 *     service role, and leak new columns by default. Threshold = today's count.
 *  2. route-guards — every app api route handler must show evidence of an
 *     auth/verify/rate-limit boundary (getUser(, requireAdmin, Stripe
 *     constructEvent, Twilio signature, CRON_SECRET, or a rate limiter), or be
 *     on the explicit allowlist below with a reason. The api subtree is
 *     excluded from every app's middleware matcher, so a new unguarded route
 *     is reachable without a session on day one.
 *  3. service-role-in-client — createServiceRole( inside a 'use client' module
 *     ships the service key to the browser (mitigated by the server-only
 *     guard, but the lint catches the intent). Must be 0.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SKIP = /(node_modules|\.next|\.next-dev|wireframe|public[\/\\]images|\.test\.[tj]sx?$)/;
const EXT = /\.(tsx?|jsx?)$/;

// Measured 2026-09-09 (PR5 landing, before PR4's trims merge — counts only
// fall from here). Ratchet down as select('*') sites are converted to
// explicit column lists.
const SELECT_STAR_THRESHOLDS = {
  customer: 12,
  provider: 13,
  admin: 7,
};

// Evidence of a per-route boundary. Case-insensitive on purpose: the limiter
// factories are PascalCase-suffixed (writeRateLimit, bookingCreateRateLimit).
const GUARD_RE = /getUser\(|requireAdmin|constructEvent|verifyTwilioSignature|CRON_SECRET|ratelimit/i;

// Intentionally public or out-of-band-authenticated routes. Each entry names
// its compensating control — add here only with a reason, never to make CI pass.
const GUARD_ALLOWLIST = [
  // Unauthenticated by design; destination pinned to our own Sentry project and
  // the ONLY control is the rate limiter, which fails closed (503) without Upstash.
  'apps/customer/app/api/monitoring/route.ts',
  'apps/provider/app/api/monitoring/route.ts',
  'apps/admin/app/api/monitoring/route.ts',
  // Browsers send CSP reports without credentials; nothing is persisted, the
  // payload is size-capped, and only directive + blocked host are logged.
  'apps/customer/app/api/csp-report/route.ts',
  'apps/provider/app/api/csp-report/route.ts',
  'apps/admin/app/api/csp-report/route.ts',
  // Login entry points: rate-limited (PR1), credential-check IS the handler.
  'apps/admin/app/api/auth/login/route.ts',
  'apps/admin/app/api/auth/logout/route.ts',
  'apps/customer/app/api/auth/start/route.ts',
  'apps/provider/app/api/auth/start/route.ts',
  'apps/customer/app/api/auth/wrong-app/route.ts',
  'apps/provider/app/api/auth/wrong-app/route.ts',
  // Public postcode lookup: rate-limited via lookupRateLimit (PR1). No session
  // by design — the funnel gate runs pre-auth.
  'apps/customer/app/api/postcode/[code]/route.ts',
  // Admin list/detail routes whose session + role check lives in the domain
  // layer (listBookings/listProviders/listTickets/getTicket via
  // requirePermission) rather than inline getUser(. The handler itself touches
  // no table directly; a new route that queries the DB inline still fails the
  // gate unless it shows a guard.
  'apps/admin/app/api/bookings/route.ts',
  'apps/admin/app/api/providers/route.ts',
  'apps/admin/app/api/tickets/route.ts',
  'apps/admin/app/api/tickets/[id]/route.ts',
  'apps/admin/app/api/kyc/route.ts',
  // Auth enforced inside runQualityAction via requireAdminPermission.
  'apps/admin/app/api/ratings/actions/route.ts',
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (SKIP.test(p)) continue;
    if (st.isDirectory()) walk(p, out);
    else if (EXT.test(name)) out.push(p);
  }
  return out;
}

const norm = (p) => p.replace(/\\/g, '/');
const appOf = (f) => {
  const n = norm(f);
  if (n.startsWith('apps/customer/')) return 'customer';
  if (n.startsWith('apps/provider/')) return 'provider';
  if (n.startsWith('apps/admin/')) return 'admin';
  return null;
};

let failures = 0;
const fail = (msg) => {
  failures++;
  console.error(`security-lint: ${msg}`);
};

// --- check 1: select('*') per app ---
const starCounts = { customer: [], provider: [], admin: [] };
for (const root of ['apps/customer', 'apps/provider', 'apps/admin']) {
  for (const f of walk(root)) {
    const src = readFileSync(f, 'utf8');
    // Starred .select('*') and bare .select() both read whole rows.
    const count = (src.match(/\.select\(\s*(['"`]\*['"`])?\s*\)/g) ?? []).length;
    if (count > 0) starCounts[appOf(f)].push({ file: norm(f), count });
  }
}
for (const [app, rows] of Object.entries(starCounts)) {
  const total = rows.reduce((n, r) => n + r.count, 0);
  const threshold = SELECT_STAR_THRESHOLDS[app];
  if (total > threshold) {
    fail(
      `select('*') in ${app}: ${total} > threshold ${threshold}\n` +
        rows.map((r) => `  ${r.file} x${r.count}`).join('\n'),
    );
  } else {
    console.log(`security-lint: select('*') in ${app}: ${total} (threshold ${threshold}) ok`);
  }
}

// --- check 2: every api route shows a guard or is allowlisted ---
const allowSet = new Set(GUARD_ALLOWLIST);
const unguarded = [];
for (const root of ['apps/customer', 'apps/provider', 'apps/admin']) {
  for (const f of walk(join(root, 'app/api'))) {
    if (!/(^|[\/\\])route\.tsx?$/.test(f)) continue;
    const name = norm(f);
    if (allowSet.has(name)) continue;
    const src = readFileSync(f, 'utf8');
    if (!GUARD_RE.test(src)) unguarded.push(name);
  }
}
if (unguarded.length > 0) {
  fail(`unguarded api routes (${unguarded.length}) — add a boundary or an allowlist entry with a reason:\n` + unguarded.map((f) => `  ${f}`).join('\n'));
} else {
  console.log('security-lint: all api routes guarded or allowlisted ok');
}

// --- check 3: createServiceRole( in use-client modules ---
// The factory's own definition (function createServiceRole() in the db
// package) is excluded — only call sites matter.
const clientLeaks = [];
for (const root of ['apps/customer', 'apps/provider', 'apps/admin', 'packages']) {
  for (const f of walk(root)) {
    const src = readFileSync(f, 'utf8');
    // The directive must be the module's first statement; a mere mention in a
    // comment (e.g. the server-only guard note in db/server.ts) is not one.
    if (!/^\s*'use client'/m.test(src)) continue;
    const calls = (src.match(/(?<!function\s)createServiceRole\(/g) ?? []).length;
    if (calls > 0) clientLeaks.push(norm(f));
  }
}
if (clientLeaks.length > 0) {
  fail(`createServiceRole( in client modules (${clientLeaks.length}):\n` + clientLeaks.map((f) => `  ${f}`).join('\n'));
} else {
  console.log('security-lint: no createServiceRole( in client modules ok');
}

if (failures > 0) {
  console.error(`\nsecurity-lint: ${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nsecurity-lint: all checks passed');
