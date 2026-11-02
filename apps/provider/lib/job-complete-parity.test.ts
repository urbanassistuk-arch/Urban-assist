import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { JOB_STATUS_TRANSITIONS } from '@urban-assist/domain/job-status';

// The completion route hands the transition to apply_provider_job_event, and
// that RPC carries its own copy of the transition map (SQL cannot import
// TypeScript). This pins the three places that must agree: the shared machine,
// the route's pre-check, and the database function.
const ROUTE_PATH = 'apps/provider/app/api/jobs/[id]/complete/route.ts';
const MIGRATION_PATH = 'supabase/migrations/20261102090000_provider_job_event_reservation.sql';

function routeSource(): string {
  return readFileSync(ROUTE_PATH, 'utf8');
}

/** Statuses captured from a single-quote literal used in gate/CAS positions. */
function captureLiterals(src: string, pattern: RegExp): string[] {
  return [...src.matchAll(pattern)].map((m) => m[1]);
}

describe('completion route agrees with JOB_STATUS_TRANSITIONS', () => {
  const predecessors = Object.entries(JOB_STATUS_TRANSITIONS)
    .filter(([, targets]) => targets.includes('completed'))
    .map(([from]) => from);

  it('the machine allows exactly one predecessor of completed', () => {
    expect(predecessors).toEqual(['in_progress']);
  });

  it('the route pre-check rejects every status except that predecessor', () => {
    // A replayed completion reaches the RPC with the booking already completed,
    // so that one status is let through and deduped there.
    const rejected = captureLiterals(routeSource(), /booking\.status !== '([a-z_]+)'/g);
    expect(rejected).toEqual(predecessors);
    expect(routeSource()).toContain("'invalid_status_transition'");
  });

  it('the route applies completion through the atomic RPC, not its own CAS', () => {
    const src = routeSource();
    expect(src).toMatch(/applyProviderJobEvent\(/);
    expect(src).toMatch(/status: 'completed'/);
    // Any local `.eq('status', ...)` write would race the RPC's reservation.
    expect(src).not.toMatch(/\.eq\('status',/);
  });

  it('the RPC transition map matches the shared machine', () => {
    const sql = readFileSync(MIGRATION_PATH, 'utf8');
    const pairs = [...sql.matchAll(/'([a-z_]+)',\s*jsonb_build_array\(([^)]*)\)/g)].map(
      ([, from, targets]) => [from, [...targets.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])],
    );
    expect(Object.fromEntries(pairs)).toEqual(JOB_STATUS_TRANSITIONS);
  });

  it('the migration tests transition membership with the JSONB ? operator', () => {
    const sql = readFileSync(MIGRATION_PATH, 'utf8');
    expect(sql).toContain('v_allowed ? p_status');
    expect(sql).not.toContain('string_to_array');
  });
});
