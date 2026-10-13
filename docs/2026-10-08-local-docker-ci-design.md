# Local Docker CI

## Scope

Repair the existing PowerShell runner rather than introduce another CI service. Run the same application checks as `.github/workflows/ci.yml` and `secret-scan.yml` against a committed source snapshot, without GitHub-hosted runner minutes. This does not deploy, change branch protection, dismiss alerts, or turn GitHub checks green.

The infrastructure work is on `chore/docker-ci-local`, based on Dependabot wave 5 so the patched dependency graph is tested. Keep the Dependabot PR's two commits unchanged.

## Run

- Preview: `pwsh -NoProfile -File scripts/local-ci-docker.ps1 -Job all -Plan`.
- All gates: `pwsh -NoProfile -File scripts/local-ci-docker.ps1 -Job all`.
- Default: omitting `-Job` also selects all seven jobs.
- One gate: use `-Job static` or `-Job gitleaks` for a short diagnostic run.
- The API-route tripwire compares against `origin/main`; use `-BaseRef` to select a different known base commit.
- Runner regression tests: `node --test scripts/local-ci-docker.test.mjs`.

`all` includes the API-route/security-probe tripwire, static checks, database-backed Vitest tests, builds for customer/provider/admin with the client-source-map guard, gitleaks history scanning, customer and provider accessibility/Lighthouse checks, and adversarial end-to-end probes. A failed job does not suppress the remaining selected jobs. Failed or partial runs exit nonzero.

## Runtime and isolation

- Node 22 and pnpm 9.0.0 match the workflow; installs use the frozen lockfile.
- The browser image version follows the committed Playwright lockfile version. A small image layer supplies Node 22 because the upstream browser image can advance Node independently.
- Each run creates its own source volume, Docker network, and Supabase project with free host ports. Only that project's database is reset between database-backed jobs.
- Database-test and browser workload containers use Docker `--init` to forward signals and reap orphaned child processes.
- Application source comes from `git archive HEAD`; uncommitted app changes are not tested. The runner's provider Lighthouse helper is overlaid separately while developing the runner.
- Host environment files and cached browser sessions are not copied. Only fresh container-local provider authentication is used for authenticated Lighthouse URLs.
- Local Supabase credentials pass via inherited environment variable names, never values in process arguments. The isolated SMS provider uses nonfunctional fixtures, not real Twilio credentials.
- Run logs and reports are retained in a private per-run temporary directory. Child output is flushed to disk as it arrives, including stderr, so evidence remains available before a command exits or if it hangs. Logs can contain test credentials; do not upload them wholesale. `summary.json` contains job statuses and durations.
- Cleanup removes only resources created for that invocation. Existing developer containers, volumes, databases, and reports are untouched.

## Coverage and constraints

Vitest must finish without skipped tests. Customer payment coverage requires both Stripe test-mode environment variables, `STRIPE_SECRET_KEY` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`; never paste their values into a command or chat. Missing credentials produce partial coverage, not a green result. Non-test keys and half-configured pairs are refused.

Run jobs sequentially. Builds and the additional Supabase stack can require more memory than Docker Desktop's current roughly 4 GB allocation. A memory failure is a blocker to resolve, not a reason to lower assertions or skip gates.

The regression tests protect default/all-job selection and workflow-job coverage, the route-surface tripwire with real Git fixtures, individual selection, credential argument safety, isolated cleanup, Windows report-directory and child-file permissions, Docker-based archive extraction, TOML configuration updates, Node/browser version selection, and authenticated provider Lighthouse configuration.

## Evidence

Local reports supplement the Dependabot PR but are not GitHub Actions job links. Production deployment and automatic PR status reporting remain outside this change.

Validation against committed source `a7090dbd68dde3a458436d06b0dd645444eba7d0`:

- Runner regressions: 17 passed on Windows; `git diff --check` passed. The live-log test reproduces the old buffering bug and verifies that output stays private, is readable before the child exits, and preserves a nonzero child exit code. A separate check protects `--init` on all five database/browser workload launches. The Windows ACL regression verifies that the report directory and new child files grant full control only to the current user.
- Docker static checks, dependency audit, route-surface tripwire, and security lint: passed.
- Docker gitleaks history scan: passed.
- All three Docker production builds and client source-map guards: passed.
- Isolated database tests: initial runs passed 857/857 with no skips. Subsequent full runs failed setup in `provider-job-events.db.test.ts` due to OTP throttling (854 passed, 3 pending). This remains a failure, not a pass.
- Browser runner: Node 22 and Corepack startup verified after repairing Node's `/opt` symlink targets. Recovered logs show 14 public-route checks passed. The authenticated matrix later timed out navigating to `/book/[serviceId]`; subsequent attempts failed to launch Chromium within 180 seconds. The overall command timed out before producing a final browser report. These runtime failures are not evidence that all page-quality assertions failed.
- Stripe test credentials were absent, so payment coverage cannot be complete.
- The initial corrected-runner attempt did not complete security E2E or provider accessibility/Lighthouse. See the subsequent diagnostic results below; the initial attempt remains incomplete.

Latest partial run: private temporary directory `ua-ci-d9aca742196d`. Customer container output was preserved to `customer-container-private.log`. Docker originally refused to stop its test container (`tried to kill container, but did not receive an exit event`). Approved Docker restart attempts timed out; no development volumes were deleted.

On resumption, Docker Desktop and its engine were running. The development database, auth, storage, and other services were healthy/running; its exited Edge Runtime was restarted successfully. Incomplete Playwright traces were rescued into `customer-incomplete/` in the private run directory. The abandoned CI project's containers, data volumes, source volume, and network were then removed successfully. Exact-name checks confirm none of its volumes/networks remain. Development resources were preserved.

A network-isolated, 20-second Chromium smoke test in the existing browser image rendered a synthetic page and exited 0. This verifies browser startup after recovery, not application quality. Docker still has approximately 4 GB of memory; the development Supabase stack alone uses approximately 1.1 GB. Memory pressure is a plausible contributor to the earlier hang, not a proven cause.

The repeated database error originates from `signInWithOtp` in `provider-job-events.db.test.ts` setup, before its assertions execute. Multiple parallel suites request OTPs for the same seeded provider; this suite has four attempts while some other suites have eight. Fixture contention remains to be fixed/verified without disabling authentication limits or masking failures.

### Resumed, bounded diagnostics

With explicit user approval, the development Supabase containers were temporarily stopped without deleting their volumes, then restarted in `finally` after each diagnostic batch. All disposable diagnostic stacks were cleaned up. Docker reported the development services running again afterward.

These runs used an in-memory diagnostic copy of the runner: Docker `--init`, container-side hard deadlines, Playwright global deadlines, zero retries, and stop-on-first-failure. Application source remained the same committed snapshot. Lighthouse was deliberately excluded; these are not all-seven-job CI results.

- Database (`ua-ci-060a38ec442d`): **857 passed, 0 failed, 0 pending**, verified from Vitest JSON. The temporary wrapper initially ran in a nested PowerShell scope and exported this report under `setup/` rather than `test/`, so its outer job status is failed despite the passing test process. Subsequent wrappers ran at script scope to correct that diagnostic-only reporting error.
- Focused customer authenticated matrix (`ua-ci-68e27be2377c`): **1 passed**, 21.5 seconds, including the previously timing-out booking route.
- Customer quality (`ua-ci-44bf6e81f54a`): **66 passed, 3 skipped, 0 failed**, 201 seconds. Missing Stripe credentials skip the payment-element case on all three viewports. With credentials present, tablet has its own existing intentional skip.
- Security E2E (same run): **91 passed, 0 skipped, 0 failed**, 13 seconds.
- Provider quality (same run): 21 passed before the diagnostic-only 240-second global deadline. This was an incomplete diagnostic, not an assertion failure.
- Provider quality rerun (`ua-ci-a22809944414`): **25 passed, 2 skipped, 0 failed**, 263 seconds, inside a 360-second global deadline. Both skips are the existing mobile-only density check on desktop/tablet.

The database flake was not reproduced with the development stack paused, but one passing rerun does not prove the shared-OTP contention is fixed. No application tests or authentication limits were changed. Normal runner retry budgets and quality/security assertions are unchanged.

### Approved Lighthouse sweep

The user approved continuation of the desktop/mobile sweep. Run `ua-ci-664a968041a2` completed in 1,975 seconds (about 33 minutes), against the same committed source. Its temporary wrapper kept the configured thresholds and three measurements per URL unchanged, added a 450-second quality-suite deadline and a 600-second deadline per Lighthouse mode, and saved each mode's reports independently so a desktop failure would not suppress mobile verification. Normal runner retry settings were retained.

- Customer desktop: **exit 0**, 15 measurements across 5 pages. Per-page median performance **0.94–0.98**.
- Customer mobile: **exit 0**, 15 measurements across 5 pages. Per-page median performance **0.77–0.79**.
- Provider desktop: **exit 0**, 18 measurements across 6 pages. Per-page median performance **0.98–1.00**.
- Provider mobile: **exit 0**, 18 measurements across 6 pages. Per-page median performance **0.78–0.98**.
- Every page had median accessibility **1.00**. No report contained a Lighthouse runtime error or changed its requested route, including protected provider pages; no login-redirect false pass was observed.
- Quality specs also reran: customer **66 passed / 3 skipped**; provider **25 passed / 2 skipped**. The customer skips still reflect absent Stripe credentials; provider skips are the existing mobile-only density check on desktop/tablet.
- Outer runner **exit 1** is expected: customer status is **partial**, provider status is **passed**. Passing Lighthouse does not erase missing payment coverage.

The development stack was stopped only during the sweep and restarted in `finally`. All 10 development containers were subsequently running (healthy where health checks exist). Exact-name checks found zero sweep-owned containers, volumes, or networks. Disposable test data was removed; private reports were retained.

An initial preflight failure occurred when applying Windows ACLs to the temporary orchestration directory, before any containers were stopped. The runner's existing ACL setup passed a new focused regression, including child-file inheritance, and did not need a production change. The successful sweep used the verified directory-creation path.

The full gate is **not green**. Remaining verification: Stripe-enabled customer payment coverage and a complete normal-runner invocation with adequate memory headroom. Passing diagnostics do not establish a complete normal-runner result.

### Seven-job authorization: preflight blocked

The owner authorized one full seven-job run, with no code or threshold changes, direct private loading of Stripe test keys from the gitignored customer environment file, sequential quality suites, the existing tablet OTP-cap skip, no OTP retry within the same 15-minute window, and immediate termination on any non-OTP failure. The owner clarified that the quality-suite OTP timeout is a **rate cap (5 sends per 15 minutes per seeded phone)**, not an application bug; earlier references to an OTP flake must not be read as a diagnosis requiring an application fix.

Read-only preflight against branch `chore/docker-ci-local`, HEAD `a7090dbd68dde3a458436d06b0dd645444eba7d0`, found incompatible runner behavior:

- `Invoke-CiJob` catches failures and explicitly continues to other requested jobs; there is no fail-fast launch parameter.
- Both quality configurations enable one immediate retry under `CI`. The runner does not override this or implement a 15-minute OTP wait.
- The runner creates a fresh per-run source volume and deletes it during cleanup. The requested existing `ua-ci-src` volume is present, but the runner exposes no source-volume parameter. Substituting its name alone would risk overwriting existing contents and deleting that volume during cleanup.
- Lighthouse already uses `--shm-size=2g`, and job bodies execute sequentially. The customer C1 test already skips tablet for the documented OTP cap; these parts need no change.

No seven-job invocation was launched. All seven local job exit codes and wall times are **not available / not run**. Payment Element C1 on mobile and desktop is **not run**. This preflight sent **zero OTP requests**, triggered no cooldown or retry, and produced no new test skips. Stripe keys were not loaded or inspected; no containers were paused or modified. The gitignored status of `apps/customer/.env` was verified by filename only.

Runner regression command `node --test scripts/local-ci-docker.test.mjs`: **exit 0, 17 passed, 0 failed, 0 skipped**, approximately 6.9 seconds. These are runner regressions, not the seven CI jobs.

GitHub job-level evidence confirms every requested gate succeeded for main `6f97e7a1937c2c2fb7bf564d98068318b8fcea26` on 2026-10-08:

- [CI run 37771721115](https://github.com/Itinerant18/Urban-assist/actions/runs/37771721115): typecheck/lint, database tests, all three app builds, customer quality/performance, provider quality/performance, and adversarial probes all concluded `success`.
- [Secret scan run 37771721140](https://github.com/Itinerant18/Urban-assist/actions/runs/37771721140): gitleaks concluded `success`.
- No differences were found between that main commit and local HEAD under `apps`, `packages`, `e2e`, or `.github/workflows`.

This is a local runner-policy blocker, not an application failure; there are no failing runtime error lines to report. A launch-only orchestration exception needs approval before proceeding. It would need to stop after the first non-OTP failure, disable immediate retries, wait out the OTP window before the single permitted retry, and preserve the existing source volume. Such a run must be described as wrapped execution rather than proof of the unchanged runner's default behavior.

The note was moved from `docs/plans/` to `docs/` with its prior evidence preserved. No code, thresholds, `.env` files, `feat/posthog-analytics`, or untracked skill directories were changed. Leave this note uncommitted for the owner.

### Full seven-job run — 2026-10-09 (main 6f97e7a)

Launched with `pwsh -NoProfile -File scripts/local-ci-docker.ps1 -Job all`; both Stripe test-mode keys were loaded into the launching session from the gitignored customer env file (prefixes asserted as `sk_test_` / `pk_test_`, values never printed). No code, threshold, retry or rate-limit changes. The development Supabase stack stayed running throughout.

| job | status | seconds |
|---|---|---|
| gitleaks | passed | 53 |
| static | passed | 93 |
| test | passed | 61 |
| build | passed | 83 |
| a11y-perf | passed | 894 |
| security-e2e | passed | 115 |
| a11y-perf-provider | passed | 803 |

Total wall time 35 minutes; runner exit 0; cleanup removed only the run's own containers, volume and network. Private reports retained at `%TEMP%\ua-ci-77f39cd34eb4` (not for upload).

Evidence:
- Vitest on the isolated database: 141 test files, all passed, no skips, 14.2 s test phase; `provider-job-events.db.test.ts` passed (3 tests, 4.0 s). The earlier OTP-contention failure did not reproduce.
- Customer quality: 68 passed, 1 skipped (tablet, documented per-phone OTP cap). Payment Element C1 ran and passed on mobile and desktop. One inline OTP login per project.
- Provider quality: 25 passed, 2 skipped (documented). Authenticated matrix passed on mobile, desktop and tablet.
- Lighthouse: all assertions processed on 5 customer URLs x 15 runs and the provider set; no threshold failures.

Status: the full local gate is green with Stripe coverage. Remaining known issue is a fixture smell, not a runner or app bug: several DB suites sign in the same seeded provider via `signInWithOtp` in parallel, so under load they can race the auth rate limit. Fix belongs in the fixtures (one shared session or distinct seeded phones per suite), tracked separately.

### Run — 2026-10-12 (main 891a32d)

#### Baseline seven-job run

Launch command:
```powershell
$customerEnv = Get-Content "apps/customer/.env" -Raw
$sec = [regex]::Match($customerEnv, "(?m)^STRIPE_SECRET_KEY=(.*)$").Groups[1].Value.Trim()
$pub = [regex]::Match($customerEnv, "(?m)^NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=(.*)$").Groups[1].Value.Trim()
if (-not $sec.StartsWith("sk_test_") -or -not $pub.StartsWith("pk_test_")) { throw "Stripe prefix check failed" }
$env:STRIPE_SECRET_KEY = $sec
$env:NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = $pub
pwsh -NoProfile -File scripts/local-ci-docker.ps1 -Job all *> $env:TEMP\ua-ci-891a32d.log
```

| job | status | seconds |
|---|---|---|
| gitleaks | passed | 55 |
| static | failed | 91 |
| test | failed | 69 |
| build | failed | 1896 |
| a11y-perf | failed | 57 |
| security-e2e | failed | 249 |
| a11y-perf-provider | failed | 544 |

Evidence:
- `gitleaks`: passed.
- `static`: failed on `security:lint` (unguarded API routes in customer/provider `platform-status` and `revalidate`, and server actions reading `FormData` without Zod in admin notifications and services).
- `test`: failed on isolated database suites (166 test files passed, 2 failed out of 168 files; 951 passed tests, 3 failed).
  - `session-revoke.db.test.ts`: passed
  - `refunds.db.test.ts`: passed
  - `admin-deactivate.db.test.ts`: passed
  - `promo-rules.db.test.ts`: failed (FK constraint violation on `promo_codes_category_id_fkey` and assertion error on RPC client release code)
  - `daily-metrics.db.test.ts`: failed (`Cannot read properties of null (reading 'day_start')`)
  - `review-hide.db.test.ts`, `ticket-messages.db.test.ts`, `booking-status-override.db.test.ts`: did not run (files do not exist in the repository at `891a32d`).
  - 20 `*.db.test.ts` files under `packages/db/src`: acceptance-rate.db.test.ts (passed), admin-deactivate.db.test.ts (passed), admin-permission-parity.db.test.ts (passed), audit-entity-filter.db.test.ts (passed), broadcast.db.test.ts (passed), catalog-media.db.test.ts (passed), claim-payout.db.test.ts (passed), daily-metrics.db.test.ts (failed), moderation.db.test.ts (passed), offer-claim.db.test.ts (passed), payout-hold.db.test.ts (passed), platform-settings.db.test.ts (passed), postcode-coverage.db.test.ts (passed), promo-rules.db.test.ts (failed), provider-documents.db.test.ts (passed), provider-job-events.db.test.ts (passed), refunds.db.test.ts (passed), rls.db.test.ts (passed), session-revoke.db.test.ts (passed), storage.db.test.ts (passed).
- `build`: failed during admin build under container memory pressure when Next.js spawned 15 workers without `--init` memory limits.
- `a11y-perf`: failed because `scripts/seed-service-skus.mjs` was renamed to `scripts/catalog-import.mjs` in PR5 (`b08811c`), missing from the volume.
- `security-e2e`: failed when isolated Supabase project was unavailable after WSL recovery.
- `a11y-perf-provider`: failed in quality provider suite due to socket connection reset on isolated Supabase forwarder.

#### Main Playwright suite (`e2e` job)

Launch command:
```powershell
$customerEnv = Get-Content "apps/customer/.env" -Raw
$sec = [regex]::Match($customerEnv, "(?m)^STRIPE_SECRET_KEY=(.*)$").Groups[1].Value.Trim()
$pub = [regex]::Match($customerEnv, "(?m)^NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=(.*)$").Groups[1].Value.Trim()
if (-not $sec.StartsWith("sk_test_") -or -not $pub.StartsWith("pk_test_")) { throw "Stripe prefix check failed" }
$env:STRIPE_SECRET_KEY = $sec
$env:NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = $pub

$adminEnv = Get-Content "apps/admin/.env" -Raw
$reval = [regex]::Match($adminEnv, "(?m)^REVALIDATE_SECRET=(.*)$").Groups[1].Value.Trim()
if (-not $reval) { throw "Missing REVALIDATE_SECRET in apps/admin/.env" }
$env:REVALIDATE_SECRET = $reval

pwsh -NoProfile -File scripts/local-ci-docker.ps1 -Job e2e *> $env:TEMP\ua-ci-891a32d-e2e.log
```

| job | status | seconds |
|---|---|---|
| e2e | failed | 852 |

Evidence:
- Playwright summary: `138 passed, 8 failed, 3 flaky, 2 skipped, 2 did not run (9.1m)` across 153 tests.
- Status of target tests in `e2e/tests/admin.e2e.spec.ts`:
  - `assign booking → audit row lands`: failed (`TimeoutError: locator.fill: Timeout 15000ms exceeded waiting for getByLabel('Email').locator('input')` in `beforeAll` `signInWithTotp`).
  - `edit a subcategory name → the customer /browse shows it after /api/revalidate`: did not run (skipped due to serial mode `beforeAll` failure).
  - `deactivate a subcategory → gone from customer /browse`: did not run (skipped due to serial mode `beforeAll` failure).

### Run — 2026-10-13 (fix/local-ci-reds-2026-10-13 c35ac97) — BLOCKED, no jobs launched

Scope: replay `fix/local-ci-reds-2026-10-13` at `c35ac97` (merge of `20c55fd` harness fix + `ecaa8e3` reds fix on top of `e00f5dc` e2e-job). No ruflo/swarm/memory_store/agent_spawn tools exist in this environment (tool search empty); coordinator worked directly.

Phase 0 — prep (done):
- script-fixed: `scripts/local-ci-docker.ps1` line 418 `node scripts/seed-service-skus.mjs && node scripts/seed-service-skus.mjs --check --allow-orphans` → `node scripts/catalog-import.mjs --force` (matches ci.yml). Committed as `20c55fd` on `chore/local-ci-e2e-job`, merged as `c35ac97` into `fix/local-ci-reds-2026-10-13`, both pushed. Runner regressions: 15 pass / 2 fail before and after (pre-existing EPERM temp-cleanup + CRLF-privacy assertion, no new regression). `seed-service-skus.mjs` confirmed absent, `catalog-import.mjs --force` confirmed present.
- env-ok: FAIL, so the runner was not started.

Env re-check numbers:
- Docker Desktop 29.8.2, cpus=16, mem=10426675200 after `.wslconfig` raised from `memory=4GB swap=2GB` to `memory=10GB swap=8GB` (backup `~\.wslconfig.bak-2026-10-13`; 10GB not 12GB because physical is 16,069 MB < 16 GiB). Docker ≥ 10 GB: PASS (within overhead).
- Ports 3000/3001/3002: free. Disk free 87.5 GB (> 20 GB): PASS. No non-supabase containers running.
- `supabase stop` OK; `supabase start` EXIT 0 after pulling mailpit v1.31.3, postgres-meta v0.100.0, studio 2026.10.05, edge-runtime v1.77.4. 10 containers Up (edge_runtime recovered from Exited 255). `supabase status` still lists 4 stopped: imgproxy, analytics, vector, pooler — all `enabled = false` in `supabase/config.toml`, so expected-disabled, not a failure.
- Free host RAM after Docker up: 1.9 GB vs required 6 GB: FAIL. Docker ≥ 10 GB + free ≥ 6 GB needs > 16 GB on this 16,069 MB host — physically impossible simultaneously.

Tiers: Tier 1 (`-Job gitleaks,static,test`), Tier 2 (`-Job build`), Tier 3 (`a11y-perf`, `security-e2e`, `a11y-perf-provider`, `e2e`) were NOT launched. No `db reset` was run. No logs, no summary.json, no vitest/playwright reports exist for `c35ac97`.

Intended launch commands (not run):
```powershell
$customerEnv = Get-Content "apps/customer/.env" -Raw
$sec = [regex]::Match($customerEnv, "(?m)^STRIPE_SECRET_KEY=(.*)$").Groups[1].Value.Trim()
$pub = [regex]::Match($customerEnv, "(?m)^NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=(.*)$").Groups[1].Value.Trim()
if (-not $sec.StartsWith("sk_test_") -or -not $pub.StartsWith("pk_test_")) { throw "Stripe prefix check failed" }
$env:STRIPE_SECRET_KEY = $sec
$env:NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = $pub
$adminEnv = Get-Content "apps/admin/.env" -Raw
$env:REVALIDATE_SECRET = [regex]::Match($adminEnv, "(?m)^REVALIDATE_SECRET=(.*)$").Groups[1].Value.Trim()
pwsh -NoProfile -File scripts/local-ci-docker.ps1 -Job gitleaks,static,test *> $env:TEMP\ua-ci-c35ac97-tier1.log
pwsh -NoProfile -File scripts/local-ci-docker.ps1 -Job build *> $env:TEMP\ua-ci-c35ac97-build.log
pwsh -NoProfile -File scripts/local-ci-docker.ps1 -Job a11y-perf *> $env:TEMP\ua-ci-c35ac97-a11y.log
pwsh -NoProfile -File scripts/local-ci-docker.ps1 -Job security-e2e *> $env:TEMP\ua-ci-c35ac97-sece2e.log
pwsh -NoProfile -File scripts/local-ci-docker.ps1 -Job a11y-perf-provider *> $env:TEMP\ua-ci-c35ac97-prov.log
pwsh -NoProfile -File scripts/local-ci-docker.ps1 -Job e2e *> $env:TEMP\ua-ci-c35ac97-e2e.log
```

| job | status | seconds |
|---|---|---|
| gitleaks | not run (blocked) | — |
| static | not run (blocked) | — |
| test | not run (blocked) | — |
| build | not run (blocked) | — |
| a11y-perf | not run (blocked) | — |
| security-e2e | not run (blocked) | — |
| a11y-perf-provider | not run (blocked) | — |
| e2e | not run (blocked) | — |

Next: free ≥ 6 GB with Docker ≥ 10 GB on this host requires closing memory hogs or accepting a lower Docker limit and recording it as an environment deviation; or run on a larger machine. Do not claim any gate green for `c35ac97`.

