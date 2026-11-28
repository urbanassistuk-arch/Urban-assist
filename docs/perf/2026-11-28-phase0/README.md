# Phase 0 — where the stress-test time actually goes (2026-11-28)

Follow-up to `docs/perf/2026-11-27-stress-all-apis/report.md`. Goal: split DB time from
app/auth time before attributing the c=200–500 breakpoints to Postgres.

## Setup

- Local Supabase stack (CLI 3.4.0) on the owner's desktop Docker, reached from the laptop
  through an SSH tunnel on 54321/54322. Fresh DB built from every migration, including
  `20261128072618`, `20261128090100` and `20261128090200` (all three also live on prod).
- Apps: `next start` production builds on the laptop, one process per app, via
  `load/stress-all-apis.mjs --build --manage-servers`.
- `pg_stat_statements` reset before each run and dumped after (`*/pg_stat_statements.tsv`).
- Caveat: every Supabase call crosses the tunnel, so absolute latencies are worse than the
  2026-11-27 run. The DB-side numbers are not affected.

## Results

| Endpoint | Breakpoint | Throughput | DB time per request | p50 at c=100 |
| --- | --- | --- | --- | --- |
| admin `GET /api/audit/export` | c=200 (latency > 5s), same as 11-27 | 98 → 26 req/s as the run goes on | ~21 ms (3.3 ms per RPC page × ~6 pages) | 1,784 ms |
| provider `GET /api/earnings/balance` | c=500 (401s) | flat ~175–233 req/s at every step | ~0.8 ms in total | 494 ms |

**Postgres is ~1% of request time on the heavy endpoint and <0.1% on the light one.**
The schema advisor findings (unindexed FKs, RLS initplan, permissive policies) were worth
fixing for hygiene and scale, but they are not what breaks these endpoints today.

### audit export
- Each export reads the entire audit log (paged 1,000 rows at a time, up to 10k), turns it
  into CSV in Node, then appends its own `EXPORT_AUDIT_CSV` row. During the run the table
  grew from 9 to 3,774 rows, so every export moved more data than the one before.
  Throughput falling over the run is that growth, not DB contention.
- The new `(created_at desc, id desc)` index is in use but was never the bottleneck.
- If this needs to scale: require a date range (or a default window), or stream the CSV.
  200 admins exporting the full log at once is not a real workload, so this is optional.

### earnings balance
- Six network round trips per request (GoTrue `getUser` + 5 PostgREST reads, all service
  role, so RLS never runs). Throughput is capped by the app tier: one Node process doing
  outbound HTTP. Latency grows in step with concurrency, which means queueing.
- **The "401/403 auth failure" breakpoint is mislabelled.** GoTrue answered all 19,959 calls
  with 200. Under load the `getUser()` fetch fails inside the Node process, supabase-js
  returns no user, and the route answers `401` (`if (!user) return 401`). A capacity
  problem gets reported to the client as "not signed in".

## Recommendations

1. **APPLIED (uncommitted):** `getRouteUser(db)` in `packages/db/src/route-auth.ts` answers
   `401` when signed out and `503` + `Retry-After` when auth is unreachable (fetch error or
   GoTrue 5xx). Swapped into all 43 customer/provider API routes that had the
   `getUser()` + `if (!user) 401` pair. Admin auth routes left as-is (their 401s mean
   "sign in again"). Rerun `provider-earnings-balance-after-503/`: same load, failures are
   now `503` (213) instead of `401`, so book-flow no longer bounces to /login and the
   provider outbox retries instead of halting.
2. **SKIPPED (owner decision 2026-11-28):** re-measuring on a Vercel preview. Previews share
   the prod Supabase project, so a stress run would load prod and write fixtures into it.
   Fluid Compute scales the app tier per instance, so the one-process ceiling measured here
   does not carry over to production.
3. **SKIPPED (YAGNI):** audit export date window. The export already forwards the page's
   filters and caps at 10k rows; prod has ~200 audit rows. Revisit if the log nears the cap.
