# One PR: CI unblock + 5 Dependabot bumps + issue #170 flag removal

Brief for the implementing agent. Read all of it before touching anything. One branch,
one PR, **eight commits in the order below**. Every commit must leave `main`-equivalent
gates green on its own (typecheck, lint, vitest, `pnpm audit --prod --audit-level=high`,
`pnpm security:lint`), so a commit can be dropped from the PR without breaking the rest.
The riskiest change (Sentry 11) is deliberately last.

## Ground rules

- Branch from current `main` (`1b69fc4` or later): `chore/deps-majors-and-flag-cleanup`.
- Commit with `git commit --only <paths>`; the owner's index has unrelated staged files.
  Check `git show --stat HEAD` file count after every commit.
- Never add session links to commits or PRs.
- Never print, log, echo or commit any value from any `.env` file.
- Do not run `pnpm update` without a version pin; pin to the exact versions listed here.
- Do not edit the five Dependabot PRs or their branches. Dependabot closes them itself
  once the manifests on `main` reach the target versions. If any is still open 10 minutes
  after merge, close it with the comment "Superseded by #<this PR>".
- `pnpm` is `9.0.0` (`packageManager` field). Lockfile v9. One `pnpm install` per commit;
  commit `pnpm-lock.yaml` with each bump.
- Local gate recipe (run from repo root, in this order, before each commit):
  ```
  pnpm install
  pnpm typecheck
  pnpm lint
  pnpm test
  pnpm audit --prod --audit-level=high
  pnpm security:lint
  ```
  Building all three apps locally OOMs; rely on CI's `build apps (*)` jobs for that.

## Facts established during analysis (do not re-derive)

| Item | Finding |
|---|---|
| CI red #1 (`Secret scan` / `gitleaks`) | Rule `curl-auth-user` fires on `docs/PLAN-stripe-dashboard-config-results-2026-10-07.md` lines 130, 136, 140, 153. The "secret" is the literal `-u "$STRIPE_SECRET_KEY:"` — a shell variable reference. False positive. Fails on `main` and on every PR. |
| CI red #2 (`typecheck / lint` job) | Dies at `pnpm audit --prod --audit-level=high`: `sharp <0.35.5` (GHSA-wq5f-xc86-pv6w, patched 0.35.5) and `source-map-js <1.2.2` (GHSA-68fv-2mgg-jv7q, patched 1.2.2), both reached via `@sentry/nextjs@10.75.0 > next@16.3.8`. `package.json` already floors `sharp@<0.35.4` to `0.35.4`; the advisory moved. Fails on `main` since 2026-10-07. |
| #165 minor/patch group | 12 packages, versions listed in Commit 3. Touches all 8 `package.json` files. Its CI was green except gitleaks. |
| #167 framer-motion 13.4.0 → 14.0.0 | Only consumer is `packages/ui/src/live-status-track.tsx` (`motion`, `useReducedMotion`). Declared in `apps/admin`, `apps/provider`, `packages/ui`. The 14.0.0 changelog's only breaking entry removes internal shims kept for `framer-motion` 13.0–13.4 compat. Its CI was green except gitleaks. |
| #169 @stripe/stripe-js 9.16.0 → 10.0.0 | Breaking: Payment Request Button removed; `paymentMethodTypes` Elements option removed (both for Endive). We use neither (grep confirmed). Type imports in use: `Stripe`, `StripeElements` (`stripe-payment-ui.ts`), `StripeCardElement` (`booking-detail.tsx` — deleted by Commit 4). Its CI was green except gitleaks. |
| #168 stripe 22.6.2 → 23.0.0 | Default API version becomes `2026-09-30.endive`; the SDK's `apiVersion` type is now the literal `'2026-09-30.endive'`, so `packages/integrations/src/stripe/client.ts:25` (`'2026-08-26.dahlia'`) fails typecheck — that is the only compile error. Endive removes `payment_method_types` from PaymentIntents/SetupIntents; we use `automatic_payment_methods: { enabled: true }` (lines 58, 76), which is fine. Other 23.0.0 changes (removed `Stripe.constructEventWithoutVerification`, `ErrorType` export, V2 list fields, `verifyHeader` default tolerance) touch nothing we call: our only server calls are `stripe.transfers.create` and `stripe().webhooks.constructEvent(body, sig, secret)`. Node ≥ 20 required; we are on 24. `supabase/functions/payment-release/index.ts` pins `esm.sh/stripe@22.4.0` + dahlia separately — out of scope, see below. |
| #166 @sentry/nextjs 10.75.0 → 11.4.0 | Compile errors: `sendDefaultPii` no longer exists (9 sites: `sentry.server.config.ts`, `sentry.edge.config.ts`, `instrumentation-client.ts` × 3 apps). Behavioural: v11 enables span streaming by default; `beforeSendTransaction` becomes a logged no-op; `beforeSendSpan` now receives `StreamedSpanJSON` (`name`, `attributes`, `is_segment`, `parent_span_id`, `status`, `end_timestamp`) instead of `SpanJSON` (`description`, `data`, `op`). Our scrubber `packages/utils/src/sentry-scrub.ts` `scrubSpanLike` reads `description` and `data` (lines 194, 196) — under v11 it would silently scrub nothing. `withSentryConfig` is already imported from `@sentry/nextjs/config` in all three `next.config.js`. Min Node 20.19, min TS 5.0.4, Next 13 dropped — all satisfied. |
| Issue #170 | `NEXT_PUBLIC_PAYMENT_ELEMENT` read in `apps/customer/lib/stripe-payment-ui.ts:53` (`isPaymentElementEnabled`), gated in `book-flow.tsx` (lines 252–267 state, 406–450 card mount, 563–590 confirm, 1206, 1238–1292 JSX, 1369, 1440) and `booking-detail.tsx` (331–345 state, 343–374 mount, 510–530 confirm, 878–905 JSX). Tests: `stripe-payment-ui.test.ts:84-92`; e2e `e2e/tests/quality.spec.ts:96-99` (card-step C1, skipped on element builds) and `:162-167` (payment-element C1, skipped unless flag). Docs: `.env.example:39`, `e2e/README.md:62-64`. Nothing in `.github/` or Playwright configs references the flag. Tips (`rating-prompt.tsx`) still use the Card Element and are explicitly "decide separately" in the issue — leave them. |

## Commit 1 — `ci: unblock gitleaks false positive and raise audit floors`

Files: `.gitleaks.toml`, `package.json`, `pnpm-lock.yaml`.

1. `.gitleaks.toml`, in `[allowlist] regexes`, add after the existing Stripe fixture entries:
   ```toml
   # Runbook docs show curl -u "$STRIPE_SECRET_KEY:" — a shell variable, not a key. The
   # curl-auth-user rule captures the -u value as the secret; allow that exact variable name.
   '''\$STRIPE_SECRET_KEY''',
   ```
   Do not add a path allowlist for the whole doc; a real key pasted there must still fail.
2. `package.json` `pnpm.overrides`: change `"sharp@<0.35.4": "0.35.4"` to
   `"sharp@<0.35.5": "0.35.5"`; add `"source-map-js@<1.2.2": "1.2.2"`. Append one sentence
   to the existing `"//"` note: `2026-10-08: sharp floor 0.35.4→0.35.5 (GHSA-wq5f-xc86-pv6w librsvg) and source-map-js floored 1.2.2 (GHSA-68fv-2mgg-jv7q), both via @sentry/nextjs > next.`
3. `pnpm install`; confirm `pnpm audit --prod --audit-level=high` exits 0 and prints no
   `high` rows. Run the gitleaks container exactly as `.github/workflows/secret-scan.yml`
   (or whichever workflow runs it — read it) does, against the working tree, and confirm
   zero findings. If Docker is unavailable locally, say so in the PR and rely on CI.

## Commit 2 — `chore(customer): remove the NEXT_PUBLIC_PAYMENT_ELEMENT flag and the Card Element fallback (#170)`

Payment Element is now the only path. Do this before the Stripe bumps so the surface they
touch is smaller.

Files: `apps/customer/lib/stripe-payment-ui.ts`, `apps/customer/lib/stripe-payment-ui.test.ts`,
`apps/customer/app/(dashboard)/book/[serviceId]/book-flow.tsx`,
`apps/customer/app/(dashboard)/bookings/[id]/booking-detail.tsx`,
`e2e/tests/quality.spec.ts`, `e2e/README.md`, `.env.example`.

1. `stripe-payment-ui.ts`: delete `isPaymentElementEnabled` (lines 52–59) and its export.
   `stripe-payment-ui.test.ts`: delete the `describe('isPaymentElementEnabled')` block
   (84–92) and the import.
2. `book-flow.tsx`:
   - Delete state `stripeElements`, `cardElementRef`, `cardReady`, `cardState` (252–260)
     and the `paymentElementEnabled` const (263) plus the comment above it.
   - In the mount effect (≈404–450): delete the whole `if (!paymentElementEnabled) { … }`
     branch including its `initStripe`, `card.mount('#card-element')` and cleanup. Keep the
     Payment Element path that follows unconditionally. Remove the now-unused
     `stripeElementColors` import at line 31 if nothing else in the file uses it (check —
     `stripe-payment-ui.ts` imports it separately, that is fine).
   - In `confirmPayment` (≈560–590): keep the `payHandle` branch unconditionally; delete the
     `confirmCardPayment` fallback (575–590) in full.
   - JSX (≈1206, 1238–1292): keep only the Payment Element markup (`id="payment-element"`,
     the express container). Delete the card skeleton, `#card-element` div and
     `cardState.error` block. At 1369 and 1440 the `disabled` expressions reference
     `paymentElementEnabled`/`cardState`; reduce to the Payment Element condition
     (`payBusy || quoteBusy || !payComplete` or whatever the element branch already is).
   - Search the file for any remaining `cardReady`, `cardState`, `cardElementRef`,
     `stripeElements`, `paymentElementEnabled`; there must be none.
3. `booking-detail.tsx`: same shape.
   - Delete `payStripe`, `payCard` state (331–332), the `paymentElementEnabled` const (335)
     and comment, the `import type { Stripe, StripeCardElement } from '@stripe/stripe-js'`
     at line 36 if no longer used, and `stripeElementColors` import (29) if unused.
   - Mount effect (343–374): delete the `if (!paymentElementEnabled)` branch incl. the
     `#retry-card-element` cleanup; keep the `retry-payment-element` path.
   - `confirmCardPayment` (510–530): keep the `retryHandle` branch; delete the fallback.
     Rename the function to `confirmRetryPayment` if the name now misleads; update callers.
   - JSX (878–905): keep the Payment Element block; delete the `#retry-card-element` div and
     its button.
4. `e2e/tests/quality.spec.ts`: delete the whole `describe('quality — card step (PR3 C1)')`
   (≈95–160). In `describe('quality — payment-element step (C1)')` delete the
   `test.skip(process.env.NEXT_PUBLIC_PAYMENT_ELEMENT !== '1', …)` (165–168). Keep the
   `STRIPE_SECRET_KEY` skip and the tablet OTP-cap skip. Fix the comment that says "the card
   walk itself skips on element builds".
5. `e2e/README.md` 62–64: replace the rollout paragraph with one line stating the Payment
   Element is the only checkout UI and the C1 quality test needs `STRIPE_SECRET_KEY`.
6. `.env.example:39`: delete the `NEXT_PUBLIC_PAYMENT_ELEMENT=` line.
7. Grep the whole repo (excluding `node_modules`, `.next*`, `docs/`) for
   `NEXT_PUBLIC_PAYMENT_ELEMENT` and `isPaymentElementEnabled`; expect zero hits outside
   this plan and git history.
8. PR body must remind the owner to delete `NEXT_PUBLIC_PAYMENT_ELEMENT` from the Vercel
   env of `urban-assist` (customer) — we cannot do that from the repo.

Verification beyond gates: `pnpm --filter @urban-assist/customer typecheck` is the one that
catches a missed reference. Run `pnpm e2e:quality -g "payment-element"` only if
`STRIPE_SECRET_KEY` and a local stack are available; otherwise state NOT RUN and rely on
CI's `a11y + perf gates (customer)` job, which runs this spec.

## Commit 3 — `chore(deps): minor-and-patch group (12 updates)`

Pin exactly these, in every `package.json` that currently declares them (use
`pnpm -r up <pkg>@<version>` per package, or edit manifests and `pnpm install`):

| package | from | to |
|---|---|---|
| @supabase/supabase-js | 2.116.0 | 2.117.2 |
| @types/node | 26.6.1 | 26.6.4 |
| jsdom | 30.1.0 | 30.1.1 |
| prettier | 3.9.8 | 3.9.9 |
| @tanstack/react-query | 5.103.1 | 5.104.1 |
| lucide-react | 1.47.0 | 1.50.0 |
| react-hook-form | 7.88.0 | 7.89.0 |
| eslint-config-next | 15.5.25 | 15.5.27 |
| @hugeicons/core-free-icons | 4.3.3 | 4.3.5 |
| @upstash/ratelimit | 2.1.0 | 2.2.0 |
| @upstash/redis | 1.38.4 | 1.39.0 |
| firebase-admin | 14.4.0 | 14.5.0 |

Keep the existing range operators (`^`), only move the floor. `eslint-config-next` stays on
15.x deliberately (it is already mismatched with `next@16.3.8` on `main`; aligning it is a
separate task). Do not touch `next`.

After install: the `firebase-admin` bump must not reintroduce a root-barrel import — run
`grep -rn "from 'firebase-admin'" apps packages | grep -v node_modules`; expect zero (domain
subpaths only, see `apps/admin` instrumentation). Gates.

## Commit 4 — `chore(deps): framer-motion 14`

`apps/admin/package.json`, `apps/provider/package.json`, `packages/ui/package.json`:
`^13.4.0` → `^14.0.0`. `pnpm install`. Confirm there is exactly one version of
`framer-motion`, `motion-dom` and `motion-utils` in the lockfile (`pnpm why framer-motion`).
`packages/ui/src/live-status-track.tsx` needs no change unless typecheck says otherwise.
Gates. Note in the PR that the provider schedule / live status track should get a 30-second
visual check on the preview deployment (the only animated consumer).

## Commit 5 — `chore(deps): stripe 23 + @stripe/stripe-js 10 on API version 2026-09-30.endive`

Files: `apps/customer/package.json`, `packages/integrations/package.json`,
`packages/integrations/src/stripe/client.ts`, `pnpm-lock.yaml`, plus any test asserting the
version string.

1. `stripe` `^22.6.2` → `^23.0.0` in both manifests; `@stripe/stripe-js` `^9.16.0` →
   `^10.0.0` in customer. `pnpm install`.
2. `packages/integrations/src/stripe/client.ts:25`: `apiVersion: '2026-09-30.endive'`. Grep
   the repo for `2026-08-26.dahlia`; update every non-edge-function occurrence (tests,
   docs under `docs/` that describe the pin). Leave `supabase/functions/payment-release/`
   as is and add one line to the PR body: "Edge function still pins esm.sh/stripe@22.4.0 +
   dahlia; it only calls transfers and runs in Deno — bump in its own deploy."
3. Read `apps/customer/app/api/stripe/webhook/route.ts`: `constructEvent(body, sig, secret)`
   keeps its default tolerance in 23; no change. Confirm no caller uses
   `Stripe.constructEventWithoutVerification` or the `ErrorType` export.
4. Confirm no `paymentMethodTypes`, `payment_method_types`, `paymentRequest(` or
   `PaymentRequestButton` anywhere (already verified on `main`; re-check after Commit 2).
5. Gates. The Stripe-dependent vitest suites (`stripe-payment-ui.test.ts`,
   `apps/customer/app/api/stripe/**`) must pass unchanged except for the version literal.
   The payments webhook on the preview deployment is proven by CI's `tests (with database)`
   and the C1 e2e; nothing further locally.

## Commit 6 — `chore(deps): @sentry/nextjs 11 with dataCollection and streamed-span scrubbing`

Files: `apps/{admin,customer,provider}/package.json`,
`apps/*/sentry.server.config.ts`, `apps/*/sentry.edge.config.ts`,
`apps/*/instrumentation-client.ts`, `packages/utils/src/sentry-scrub.ts`,
`packages/utils/src/sentry-scrub.test.ts`, `packages/utils/src/sentry-wiring.test.ts`,
`pnpm-lock.yaml`.

1. Bump `"@sentry/nextjs": "^10"` → `"^11.4.0"` in the three apps. `pnpm install`.
2. In all nine init files replace `sendDefaultPii: false,` with the most restrictive
   `dataCollection` block. Put it in ONE place: export
   `SENTRY_DATA_COLLECTION` from `packages/utils/src/sentry-scrub.ts` and import it, so the
   nine files stay identical in intent:
   ```ts
   /** v11 replacement for sendDefaultPii:false — collect no PII categories by default. */
   export const SENTRY_DATA_COLLECTION = {
     userInfo: false,
     cookies: false,
     httpHeaders: { request: false, response: false },
     httpBodies: [],
     urlQueryParams: false,
     genAI: { inputs: false, outputs: false },
     databaseQueryData: false,
     graphQL: { document: false, variables: false },
   } as const;
   ```
   If the v11 type rejects `false` for `httpHeaders.request`/`response` or `urlQueryParams`,
   use `{ deny: ['*'] }`; check the installed `node_modules/@sentry/core` types rather than
   guessing, and record which form compiled in the PR body.
3. Remove `beforeSendTransaction` from all nine inits (it is a no-op under streaming and
   logs a warning). Keep `beforeSend` and `beforeSendSpan`.
4. `sentry-scrub.ts` `scrubSpanLike` (around lines 183–200): make it shape-agnostic. Scrub
   `description` **and** `name` through `scrubUrl`; scrub `data` **and** `attributes`
   through `scrubValue`. Also scrub `attributes['http.url']`, `attributes['url.full']`,
   `attributes['db.statement']` and `attributes['sentry.origin']` only if present (they
   are string attributes under OpenTelemetry naming). Do not special-case `is_segment`:
   scrub every span the same way; the segment span is what the transaction used to be.
5. Tests:
   - `sentry-scrub.test.ts`: for every existing span-scrub case, add a twin that feeds the
     v11 shape (`{ name, attributes, is_segment: true }`) and asserts the same redactions.
   - `sentry-wiring.test.ts`: wherever it asserts `sendDefaultPii === false`, assert the
     `dataCollection` object instead (deep-equal to `SENTRY_DATA_COLLECTION`), and assert
     `beforeSendTransaction` is **absent**.
   - `apps/customer/lib/sentry-pipeline.test.ts` is DSN-gated. If `SENTRY_DSN` is present
     in `apps/customer/.env`, run it: `pnpm vitest run apps/customer/lib/sentry-pipeline`.
     It must pass; it is the only test that proves the assembled v11 pipeline leaks nothing.
     If no DSN locally, say NOT RUN and ask the owner to run it once before merge.
6. `instrumentation-client.ts` exports `onRouterTransitionStart = Sentry.captureRouterTransitionStart`.
   Confirm the export still exists in 11.4.0 (it should); if it was renamed, follow the
   type error, do not delete the hook.
7. `next.config.js` × 3: `withSentryConfig(nextConfig, { … })` — v11 removed some
   deprecated build-time options. Read the options object in each file and check each key
   against `node_modules/@sentry/nextjs/build/types/config/types.d.ts`. Remove only keys the
   type no longer accepts and list them in the PR body.
8. Gates. Then start one app locally (`pnpm --filter @urban-assist/customer dev`, output to
   a file, never piped) with the DSN present, hit `/`, and confirm the dev log shows no
   `[Sentry]` deprecation or "ACTION REQUIRED" warning. Paste the absence (or the lines) in
   the PR body.

## Commit 7 — `docs: record the dependency floors and flag removal`

Update `docs/PLAN-deps-majors-and-flag-cleanup-2026-10-08.md` (this file) with a short
"Outcome" section: versions landed, anything skipped and why, and the local-vs-CI
verification table. One commit, docs only.

## Commit 8 (only if needed) — follow-ups discovered

Anything a gate forced you to touch that is not covered above goes in its own commit with a
message that names the gate (e.g. `fix(provider): type narrowing after react-hook-form 7.89`).
Keep such commits minimal and explain each in the PR body. Do not fold them into the bumps.

## Out of scope — do not do

- Bumping `next`, `eslint-config-next` to 16, React, Tailwind, Supabase CLI.
- Migrating tips (`rating-prompt.tsx`) off the Card Element.
- The Deno edge function's Stripe pin.
- Removing the `.gitleaks-baseline.json` or re-baselining.
- Enabling Sentry Session Replay or changing sample rates.
- Touching `apps/admin/.env` or any Vercel env (owner does those).
- Closing the Dependabot PRs by hand before merge.

## PR

Title: `chore: unblock CI, land Dependabot majors (stripe 23, stripe-js 10, sentry 11, framer-motion 14) + minors, remove Payment Element flag (#170)`

Body must contain:
1. A table: commit → what → gate evidence (local run output summary or "CI only").
2. "Closes #170".
3. "Supersedes #165 #166 #167 #168 #169" (Dependabot will auto-close; this line is for the
   humans).
4. Owner actions after merge: delete `NEXT_PUBLIC_PAYMENT_ELEMENT` from the customer Vercel
   project; run `sentry-pipeline.test.ts` once with a DSN if it was NOT RUN locally; decide
   the edge-function Stripe bump.
5. The exact `dataCollection` form that compiled, and the list of removed `withSentryConfig`
   keys (possibly empty).
6. The 30-second preview checks: provider schedule animation (framer-motion), customer
   `/book/<sku>` pay step renders the Payment Element with no flag, booking-detail retry
   renders the element.

End the PR description with:

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## Outcome — 2026-10-08

Implemented in the isolated `chore/deps-majors-and-flag-cleanup` worktree based on
`1b69fc4`; the owner's checkout and the five Dependabot branches remain untouched.

### Versions and behavior

- Audit floors: sharp 0.35.5 and source-map-js 1.2.2. The Gitleaks change allows only
  the documented shell-variable reference, not a document path or new baseline entry.
- Minor/patch targets: @supabase/supabase-js 2.117.2, @types/node 26.6.4, jsdom 30.1.1,
  prettier 3.9.9, @tanstack/react-query 5.104.1, lucide-react 1.50.0,
  react-hook-form 7.89.0, eslint-config-next 15.5.27, @hugeicons/core-free-icons 4.3.5,
  @upstash/ratelimit 2.2.0, @upstash/redis 1.39.0, firebase-admin 14.5.0.
- Framer Motion, motion-dom and motion-utils: one resolved version each, 14.0.0.
- Stripe Node 23.0.0 + Stripe.js 10.0.0, with Node API pin `2026-09-30.endive`.
  Historical Phase 0 notes distinguish the old fix from the current pin.
- Sentry Next.js 11.4.0. The first caret-range install selected 11.5.0; a targeted
  `pnpm update @sentry/nextjs@11.4.0` corrected it before validation and commit.
  Manifests retain `^11.4.0`; the lockfile resolves exactly 11.4.0.
- Booking checkout and retry always mount Payment + Express Checkout Elements.
  Tips remain on Card Element. Next 16.3.8, React/React DOM 19.3.0, Tailwind 4.3.3,
  and the Deno payment-release Stripe pin are unchanged.

All nine Sentry initializers share `SENTRY_DATA_COLLECTION`. The compiled form uses
`httpHeaders: { request: false, response: false }`, `urlQueryParams: false`,
`httpBodies: [] as []`, and false values for userInfo, cookies, databaseQueryData,
GenAI inputs/outputs and GraphQL document/variables. The installed types also expose
queues and stackFrameVariables (defaulting on), so both are explicitly false.
The empty tuple annotation makes the otherwise `as const` object assignable to the
SDK's mutable body-target array without enabling any body collection.

`beforeSendTransaction` is absent from all initializers; `beforeSendSpan` handles
segment and child spans. The existing scrubber already handled name/attributes as
well as description/data; new tests prove both forms, URL attributes, nested PII,
unchanged tracing metadata, and redaction of raw SQL statements. **No
withSentryConfig keys were removed:** all existing keys remain supported in 11.4.0,
including the customer's bundle-size optimizations. Router transition hooks remain.

### Local versus CI verification

Local runtime: pnpm 9.0.0, Node 25.6.0 (CI uses Node 22). The gate sequence is install,
typecheck, lint, tests, production audit at high severity, security lint. Lint retains
pre-existing warnings; passing does not mean warning-free.

| Check | Local evidence | CI / remaining evidence |
|---|---|---|
| Commit 1 `985d965` | Typecheck, lint, audit, security lint exit 0; 764 selected tests pass | Full database and build jobs |
| Commit 2 `552a2b9` | All selected gates exit 0; 763 tests pass after flag test removal | Customer C1 and preview retry check |
| Commit 3 `d2c9554` | All selected gates exit 0; 763 tests pass; no Firebase root-barrel imports | Build all apps |
| Commit 4 `fbf869c` | All selected gates exit 0; 763 tests pass; motion packages deduplicated | Provider animation preview check |
| Commit 5 `ca44942` | All selected gates exit 0; 763 tests pass, including Stripe UI/webhook suites | Full database and customer C1 jobs |
| Commit 6 `c0cb0c4` | All selected gates exit 0; 768 tests pass; 52 focused privacy/wiring tests pass | Build all apps |
| Commit 7 `a49073d` | Documentation only; all selected gates exit 0; 768 tests pass | CI |
| Sentry real-DSN pipeline | 1 passed, 0 failed/skipped; transport intercepted, no test envelope forwarded | No owner rerun required |
| Customer dev smoke | GET / on port 3117 returned 200; local Supabase only; zero Sentry deprecation/ACTION REQUIRED lines; task-owned server stopped | Preview browser behavior |
| Database + chef integration suites | NOT RUN in final local gates: running local schema lacks `20261007000000`; no reset/migration performed | `tests (with database)` is authoritative |
| Customer Payment Element C1 | NOT RUN locally: no isolated, current-schema test stack; no live credentials copied | `a11y + perf gates (customer)` |
| Production builds | NOT RUN locally, as requested to avoid OOM | `build apps (*)` |
| Gitleaks | BLOCKED: proper main-checkout pre-change scan returned 36 findings, not expected 4; stopped without triage or baseline changes | Owner authorized continuation with CI as authoritative scan gate |

Local Vitest excludes `**/*.db.test.ts` and `**/chef-e2e.ts`; the selected suite has
zero skipped tests. The worktree has no app/root `.env` files; inherited Supabase and
Stripe settings are removed from the test environment. Main customer env resolves
to 127.0.0.1; main provider/admin envs resolve to the live project and are never loaded
by the test runner. `vitest.setup.ts` loads no environment file. CI's fixture DSN
runs the intercepted pipeline in each selected suite; a separate run used the
customer's configured DSN without printing it.

### Follow-up and owner actions

The flag-reference check also found obsolete forwarding in `scripts/local-ci-docker.ps1`,
not listed in the original targets. The separate commit 8 removes both forwarding
blocks and renames the card-step messages to payment-element C1. Credential plumbing
is unchanged.

After merge, delete `NEXT_PUBLIC_PAYMENT_ELEMENT` from the customer Vercel project
`urban-assist`. Decide the separate Deno edge-function upgrade. Before merge, allow
CI to complete and spend 30 seconds on the provider schedule/live-status animation,
customer booking Payment Element without a flag, and booking-detail retry Element.
Dependabot PRs are not closed manually before merge.
