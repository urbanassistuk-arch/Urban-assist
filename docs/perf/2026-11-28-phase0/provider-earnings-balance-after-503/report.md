# Urban Assist — Full API Stress & Breakpoint Report (2026-11-28)

Literal measured output from `load/stress-all-apis.mjs` (`autocannon` v8.0.0, Node v25.6.0). Zero invented targets.

## Run Configuration

- Targets: customer `http://127.0.0.1:3000`, provider `http://127.0.0.1:3001`, admin `http://127.0.0.1:3002`
- Supabase Backend: `http://127.0.0.1:54321` (validated by `load/target-guard.mjs`)
- Concurrency Steps: `[200, 350, 500]`
- Step Duration: `15s` · Cooldown: `5s`
- Total Manifest Routes: `103` · Tested: `1` · Skipped/Blocked: `0`

## Summary Table

| App | Method | Endpoint | Auth | Max Safe Concurrency | Peak req/s | Safe p99 (ms) | Breakpoint Concurrency | Failure Mode |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| provider | GET | `/api/earnings/balance` | provider | 200 | 215.94 | 2701 | 350 | 500 DB/pool |

## Skipped / Blocked Routes

| App | Method | Endpoint | Auth | Category | Reason |
| --- | --- | --- | --- | --- | --- |

## Measured Breakpoints Ranked (Lowest Concurrency First)

- **provider `GET /api/earnings/balance`**: breakpoint @ `350` (500 DB/pool), peak safe req/s=`215.94`, max p99=`3025ms`
