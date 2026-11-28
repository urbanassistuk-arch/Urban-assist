# Urban Assist — Full API Stress & Breakpoint Report (2026-11-28)

Literal measured output from `load/stress-all-apis.mjs` (`autocannon` v8.0.0, Node v25.6.0). Zero invented targets.

## Run Configuration

- Targets: customer `http://127.0.0.1:3000`, provider `http://127.0.0.1:3001`, admin `http://127.0.0.1:3002`
- Supabase Backend: `http://127.0.0.1:54321` (validated by `load/target-guard.mjs`)
- Concurrency Steps: `[25, 50, 100, 200, 350]`
- Step Duration: `15s` · Cooldown: `5s`
- Total Manifest Routes: `103` · Tested: `1` · Skipped/Blocked: `0`

## Summary Table

| App | Method | Endpoint | Auth | Max Safe Concurrency | Peak req/s | Safe p99 (ms) | Breakpoint Concurrency | Failure Mode |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| admin | GET | `/api/audit/export` | admin | 100 | 98.4 | 2892 | 200 | latency > 5s |

## Skipped / Blocked Routes

| App | Method | Endpoint | Auth | Category | Reason |
| --- | --- | --- | --- | --- | --- |

## Measured Breakpoints Ranked (Lowest Concurrency First)

- **admin `GET /api/audit/export`**: breakpoint @ `200` (latency > 5s), peak safe req/s=`98.4`, max p99=`9624ms`
