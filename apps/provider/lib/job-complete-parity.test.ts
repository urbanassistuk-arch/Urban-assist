import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { JOB_STATUS_TRANSITIONS } from '@urban-assist/domain/job-status';

// The completion route does its own compare-and-set instead of going through
// updateJobStatus (booking-service), so nothing structurally stops it from accepting
// a transition the status machine forbids. This pins both halves of the rule
// "only in_progress -> completed is legal" so they cannot drift apart.
const ROUTE_PATH = 'apps/provider/app/api/jobs/[id]/complete/route.ts';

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
    // route.ts:39 — `if (booking.status !== 'in_progress') throw invalid_status_transition`
    const rejected = captureLiterals(routeSource(), /booking\.status !== '([a-z_]+)'/g);
    expect(rejected).toEqual(predecessors);
    expect(routeSource()).toContain("'invalid_status_transition'");
  });

  it('the route CAS update only lands from that predecessor', () => {
    // The update chain ends in `.eq('status', 'in_progress')`; any other literal there
    // would let a stale/different state be overwritten into completed.
    const cas = captureLiterals(routeSource(), /\.eq\('status', '([a-z_]+)'\)/g);
    expect(cas).toEqual(predecessors);
    expect(routeSource()).toMatch(/status: 'completed'/);
  });
});
