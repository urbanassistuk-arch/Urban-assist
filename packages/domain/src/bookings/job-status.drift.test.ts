import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { JOB_STATUS_RANK, JOB_STATUS_TRANSITIONS } from './job-status';

// The provider lifecycle is enforced twice: in TS (UI + outbox replay) and in
// public.apply_provider_job_event (the DB is the real gate). Nothing else ties
// them together, so this test reads the NEWEST migration that defines the
// function and fails when either copy changes alone.
const MIGRATIONS = join(__dirname, '../../../../supabase/migrations');

function newestDefinition(): string {
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
  const body = files
    .map((f) => readFileSync(join(MIGRATIONS, f), 'utf8'))
    .filter((sql) => /function\s+public\.apply_provider_job_event\s*\(/i.test(sql))
    .at(-1);
  if (!body) throw new Error('apply_provider_job_event not found in migrations');
  return body;
}

describe('provider lifecycle: TS matches public.apply_provider_job_event', () => {
  const sql = newestDefinition();

  it('transition table is identical', () => {
    const block = sql.match(/v_transitions\s+constant\s+jsonb\s*:=\s*jsonb_build_object\(([\s\S]*?)\);/i);
    expect(block, 'v_transitions block').toBeTruthy();
    const db: Record<string, string[]> = {};
    for (const m of block![1].matchAll(/'(\w+)'\s*,\s*jsonb_build_array\(([^)]*)\)/g)) {
      db[m[1]] = [...m[2].matchAll(/'(\w+)'/g)].map((x) => x[1]);
    }
    expect(db).toEqual(JOB_STATUS_TRANSITIONS);
  });

  it('every provider transition is allowed by the bookings status guard trigger', () => {
    const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
    const guard = files
      .map((f) => readFileSync(join(MIGRATIONS, f), 'utf8'))
      .filter((s) => /function\s+public\.guard_booking_status_transition\s*\(/i.test(s))
      .at(-1);
    expect(guard, 'guard_booking_status_transition migration').toBeTruthy();
    const allowed = new Set(
      [...guard!.matchAll(/'(\w+)'\s*,\s*jsonb_build_array\(([^)]*)\)/g)].flatMap((m) =>
        [...m[2].matchAll(/'(\w+)'/g)].map((x) => `${m[1]}->${x[1]}`),
      ),
    );
    for (const [from, tos] of Object.entries(JOB_STATUS_TRANSITIONS)) {
      for (const to of tos) expect(allowed.has(`${from}->${to}`), `${from}->${to}`).toBe(true);
    }
  });

  it('rank ordering is identical for every ranked DB status', () => {
    const block = sql.match(/v_current_rank\s*:=\s*case[\s\S]*?end;/i);
    expect(block, 'v_current_rank CASE').toBeTruthy();
    const db = Object.fromEntries(
      [...block![0].matchAll(/when\s+'(\w+)'\s+then\s+(\d+)/g)].map((m) => [m[1], Number(m[2])]),
    );
    for (const [status, rank] of Object.entries(db)) {
      expect(JOB_STATUS_RANK[status], status).toBe(rank);
    }
  });
});
