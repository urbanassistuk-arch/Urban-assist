import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROLE_OPTIONS, permissionsFromRoles } from './admin-policy';

// Analyst is read-only (PR14, module 6). Two guarantees, both cheap:
//  1. the policy grants analyst nothing but the audit view;
//  2. every mutating admin API route is gated by a permission check that an
//     analyst cannot pass, or is one of the known non-admin routes (auth,
//     telemetry, cron). A new POST route without a guard fails this test.
const API_ROOT = join(__dirname, '..', 'app', 'api');
const MUTATING = /export async function (POST|PATCH|PUT|DELETE)\b/;
// Routes that are not admin actions: own-session auth, browser telemetry, cron.
const NON_ADMIN_ROUTES = new Set([
  'auth/login/route.ts',
  'auth/logout/route.ts',
  'auth/mfa/verify/route.ts',
  'auth/password/route.ts',
  'csp-report/route.ts',
  'monitoring/route.ts',
  'cron/aggregate/route.ts',
  'cron/purge-dbs-scans/route.ts',
  'cron/backfill-metrics/route.ts',
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name === 'route.ts') out.push(p);
  }
  return out;
}

describe('analyst is read-only', () => {
  it('the policy grants analyst only the audit view', () => {
    const perms = permissionsFromRoles(['analyst']);
    expect(Object.entries(perms).filter(([, v]) => v).map(([k]) => k)).toEqual(['can_view_audit_log']);
    expect(ROLE_OPTIONS.some((r) => r.code === 'analyst')).toBe(true);
  });

  it('every mutating admin route is permission-gated (or a known non-admin route)', () => {
    const offenders: string[] = [];
    for (const file of walk(API_ROOT)) {
      const rel = relative(API_ROOT, file).replace(/\\/g, '/');
      const src = readFileSync(file, 'utf8');
      if (!MUTATING.test(src) || NON_ADMIN_ROUTES.has(rel)) continue;
      const gated =
        /requireAdminPermission\(/.test(src) ||
        /checkSuperAdmin\(/.test(src) ||
        // An explicit role list is fine as long as analyst is not in it.
        (/requireAdminRole\(\[/.test(src) && !/requireAdminRole\(\[[^\]]*'analyst'/.test(src));
      if (!gated) offenders.push(rel);
    }
    expect(offenders).toEqual([]);
  });

  it('the non-admin allowlist only names routes that exist', () => {
    // A renamed or deleted route would otherwise leave a stale exemption behind.
    for (const rel of NON_ADMIN_ROUTES) expect(statSync(join(API_ROOT, rel)).isFile(), rel).toBe(true);
  });
});
