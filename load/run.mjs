#!/usr/bin/env node
// Phase 5 load runner (BLOCKED pending staging — see load/README.md).
//
// Safety order of operations:
//   1. target guard throws before any socket opens
//   2. reachability probe fails fast on a dead origin
//   3. authenticated scenarios are opt-in via env (cookie + ids)
//   4. booking creation is doubly opt-in (it writes rows)
//
// Output is a baseline file with LITERAL measured figures, mirroring the
// docs/perf/baseline-2026-08-23 convention. No invented targets anywhere.

import autocannon from 'autocannon';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { assertLoadTarget } from './target-guard.mjs';

const AUTOCANNON_VERSION = createRequire(import.meta.url)('autocannon/package.json').version;

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : fallback;
}

const flag = (name) => process.argv.includes(`--${name}`);

const ORIGIN = process.env.LOAD_TARGET_ORIGIN;
const DURATION = Number(arg('duration', 30));
const CONNECTIONS = Number(arg('connections', 10));

const CATEGORY_SLUG = process.env.LOAD_CATEGORY_SLUG || 'cleaning';
const COOKIE = process.env.LOAD_COOKIE;
const ADDRESS_ID = process.env.LOAD_ADDRESS_ID;
const PROVIDER_SERVICE_ID = process.env.LOAD_PROVIDER_SERVICE_ID;
const BOOKINGS_ENABLED = process.env.LOAD_ENABLE_BOOKING_CREATION === '1';

function futureIso() {
  return new Date(Date.now() + 14 * 24 * 60 * 60_000).toISOString();
}

/** Scenario catalogue — the four paths named in the testing plan. */
export function buildScenarios(env = process.env) {
  const slug = env.LOAD_CATEGORY_SLUG || 'cleaning';
  const authedBody =
    env.LOAD_COOKIE && env.LOAD_ADDRESS_ID && env.LOAD_PROVIDER_SERVICE_ID
      ? {
          address_id: env.LOAD_ADDRESS_ID,
          provider_service_id: env.LOAD_PROVIDER_SERVICE_ID,
          scheduled_at: new Date(Date.now() + 14 * 864e5).toISOString(),
        }
      : null;

  const scenarios = [
    {
      name: 'browse',
      method: 'GET',
      path: '/browse',
    },
    {
      name: 'category-page',
      method: 'GET',
      path: `/services/${slug}`,
    },
  ];

  if (!authedBody) {
    scenarios.push({
      name: 'api-quote',
      method: 'POST',
      path: '/api/quote',
      skipReason:
        'needs LOAD_COOKIE + LOAD_ADDRESS_ID + LOAD_PROVIDER_SERVICE_ID (route 401s anonymously)',
    });
  } else {
    scenarios.push({
      name: 'api-quote',
      method: 'POST',
      path: '/api/quote',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(authedBody),
    });
  }

  if (!authedBody || !BOOKINGS_ENABLED) {
    scenarios.push({
      name: 'booking-create',
      method: 'POST',
      path: '/api/bookings',
      skipReason:
        'doubly opt-in: needs the auth env trio AND LOAD_ENABLE_BOOKING_CREATION=1 (it writes rows)',
    });
  } else {
    scenarios.push({
      name: 'booking-create',
      method: 'POST',
      path: '/api/bookings',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...authedBody, payment_method: 'cash' }),
    });
  }

  return scenarios;
}

async function runScenario(target, scenario) {
  const result = await autocannon({
    url: target.origin + scenario.path,
    method: scenario.method,
    headers: {
      ...(scenario.headers ?? {}),
      ...(process.env.LOAD_COOKIE ? { cookie: process.env.LOAD_COOKIE } : {}),
    },
    body: scenario.body,
    duration: DURATION,
    connections: CONNECTIONS,
  });

  const latency = result.latency;
  return {
    name: scenario.name,
    path: scenario.path,
    method: scenario.method,
    duration: DURATION,
    connections: CONNECTIONS,
    requestsAvg: Math.round(result.requests.average * 10) / 10,
    latencyP50: latency.p50,
    latencyP90: latency.p90,
    latencyP99: latency.p99_9 === undefined ? latency.p99 : latency.p99,
    errors: result.errors,
    non2xx: result.non2xx,
    timeouts: result.timeouts,
  };
}

function markdownBaseline(targetHost, runs) {
  const today = new Date().toISOString().slice(0, 10);
  const lines = [
    `# Load baseline — ${targetHost} — ${today}`,
    '',
    'Phase 5 output of `docs/PLAN-testing-2026-08-25.md`. Literal measured figures only;',
    'no invented targets. Every later load run diffs against this file.',
    '',
    '## Environment',
    '',
    `- Target: \`${targetHost}\` (guard-checked by load/target-guard.mjs)`,
    `- autocannon ${AUTOCANNON_VERSION} · Node ${process.version}`,
    `- Duration ${DURATION}s per scenario · ${CONNECTIONS} connections`,
    `- Date: ${new Date().toISOString()}`,
    '',
    '| Scenario | Method | Path | req/s avg | p50 ms | p90 ms | p99 ms | errors | non2xx |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];

  for (const r of runs) {
    lines.push(
      `| ${r.name} | ${r.method} | \`${r.path}\` | ${r.requestsAvg} | ${r.latencyP50} | ` +
        `${r.latencyP90} | ${r.latencyP99} | ${r.errors} | ${r.non2xx} |`,
    );
  }

  lines.push('', '## Skipped', '');
  for (const s of buildScenarios()) {
    if (s.skipReason) lines.push(`- \`${s.name}\` — ${s.skipReason}`);
  }

  return lines.join('\n') + '\n';
}

async function main() {
  // Guard FIRST — nothing below runs unless the target is provably safe.
  let target;
  try {
    target = assertLoadTarget(ORIGIN);
  } catch (err) {
    console.error(String(err.message));
    process.exitCode = 2;
    return;
  }
  console.log(`[load] target OK: ${target.origin}`);

  try {
    await fetch(target.origin, { signal: AbortSignal.timeout(5000) });
  } catch {
    console.error(`[load] target unreachable at ${target.origin} — start it first.`);
    process.exitCode = 2;
    return;
  }

  const wanted = arg('scenario', 'all');
  const runnable = buildScenarios().filter(
    (s) => (wanted === 'all' || s.name === wanted) && !s.skipReason,
  );

  if (!runnable.length) {
    const skipped = buildScenarios().filter((s) => s.skipReason);
    console.error('[load] nothing to run. Available scenarios:');
    for (const s of skipped) console.error(`  - ${s.name}: ${s.skipReason}`);
    process.exitCode = 2;
    return;
  }

  const runs = [];
  for (const scenario of runnable) {
    process.stdout.write(`[load] running ${scenario.name} (${DURATION}s)…\n`);
    runs.push(await runScenario(target, scenario));
  }

  for (const r of runs) {
    console.log(
      `${r.name.padEnd(16)} req/s=${String(r.requestsAvg).padStart(7)}  ` +
        `p50=${String(r.latencyP50).padStart(5)}ms  p90=${String(r.latencyP90).padStart(6)}ms  ` +
        `p99=${String(r.latencyP99).padStart(6)}ms  errors=${r.errors}  non2xx=${r.non2xx}`,
    );
  }

  const dir = path.join('docs', 'perf', `${new Date().toISOString().slice(0, 10)}-load`);
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'baseline.md');
  writeFileSync(file, markdownBaseline(target.host, runs));
  console.log(`[load] baseline written to ${file}`);
}

// Only execute when run directly (the vitest suite imports the helpers).
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
