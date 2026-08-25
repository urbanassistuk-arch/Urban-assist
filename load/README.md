# Load testing (Phase 5) — BLOCKED until staging exists

The plan is explicit: **do not start** generating load until a staging
environment is provisioned. Everything in this directory is ready to run the
moment it is, and physically cannot run against production before that:

- `target-guard.mjs` asserts the target host **before any socket opens**.
  There is no default origin. Local hosts always pass; any remote host must be
  explicitly allowlisted via `LOAD_ALLOWED_HOSTS`; the production Supabase host
  (`xouanfmyieodnqmmkuxi.supabase.co`), anything derived from
  `apps/customer/.env*`, and `LOAD_FORBIDDEN_HOSTS` entries are rejected even
  if allowlisted. The rejection paths are pinned by unit tests in
  `target-guard.test.ts`.

## Unblocking checklist (from docs/PLAN-testing-2026-08-25.md)

1. Provision a staging Supabase project — separate from `xouanfmyieodnqmmkuxi`
   (that one is production).
2. Supply its URL/keys as CI secrets / env vars.
3. Confirm Stripe is in **test** mode for that environment.
4. Deploy the three apps to a staging origin, then add that hostname to
   `LOAD_ALLOWED_HOSTS`.
5. For the authenticated scenarios, create one test customer on staging and
   capture a session cookie (`LOAD_COOKIE`), plus a real address /
   provider-service UUID pair from the staging DB (`LOAD_ADDRESS_ID`,
   `LOAD_PROVIDER_SERVICE_ID`).

## Usage

```bash
# anonymous paths only (safe defaults):
LOAD_TARGET_ORIGIN=https://<staging-app-host> \
LOAD_ALLOWED_HOSTS=<staging-app-host> \
node load/run.mjs

# single scenario / tuned pressure:
node load/run.mjs --scenario category-page --duration 60 --connections 25
```

Authenticated scenarios activate when `LOAD_COOKIE`, `LOAD_ADDRESS_ID` and
`LOAD_PROVIDER_SERVICE_ID` are all set. Booking creation additionally requires
`LOAD_ENABLE_BOOKING_CREATION=1` because it writes rows — schedule cleanup
afterwards or use throwaway test data only.

## Output

Each run appends nothing; it writes `docs/perf/<date>-load/baseline.md` with
literal measured figures (req/s, p50/p90/p99, errors, non2xx) following the
`docs/perf/baseline-2026-08-23` convention: measured numbers, no invented
targets. Later runs diff against earlier baselines by hand.
