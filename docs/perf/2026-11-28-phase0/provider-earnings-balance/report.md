# Urban Assist — Full API Stress & Breakpoint Report (2026-11-28)

Literal measured output from `load/stress-all-apis.mjs` (`autocannon` v8.0.0, Node v25.6.0). Zero invented targets.

## Run Configuration

- Targets: customer `http://127.0.0.1:3000`, provider `http://127.0.0.1:3001`, admin `http://127.0.0.1:3002`
- Supabase Backend: `http://127.0.0.1:54321` (validated by `load/target-guard.mjs`)
- Concurrency Steps: `[50, 100, 200, 350, 500]`
- Step Duration: `15s` · Cooldown: `5s`
- Total Manifest Routes: `103` · Tested: `1` · Skipped/Blocked: `0`

## Summary Table

| App | Method | Endpoint | Auth | Max Safe Concurrency | Peak req/s | Safe p99 (ms) | Breakpoint Concurrency | Failure Mode |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| provider | GET | `/api/earnings/balance` | provider | 350 | 232.67 | 4579 | 500 | 401/403 auth failure |

## Skipped / Blocked Routes

| App | Method | Endpoint | Auth | Category | Reason |
| --- | --- | --- | --- | --- | --- |

## Measured Breakpoints Ranked (Lowest Concurrency First)

- **provider `GET /api/earnings/balance`**: breakpoint @ `500` (401/403 auth failure), peak safe req/s=`232.67`, max p99=`7012ms`
