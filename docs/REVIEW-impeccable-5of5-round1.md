# Review — `feat/impeccable-5of5-pr1-pr7` @ `1d8e048` (round 1)

Reviewed against the acceptance blocks in `docs/PLAN-impeccable-5of5-2026-09-05.md`. Verdict: **not mergeable yet — the gate this branch adds is red on landing**, which the plan's first principle forbids. Five blocking fixes, four owner decisions, then re-run. Nothing here is architectural; the work is sound, the last mile was not executed against a running server.

## What passes (verified, not taken from the handoff note)

| Gate | Result |
|---|---|
| `node scripts/design-lint.mjs` | OK — all six new rules print nothing (0 hits); `offMenuShadow 23/27`, `rounded3xl 13/13` unchanged |
| `pnpm -r typecheck` | 11/11 packages clean |
| `pnpm exec vitest run` | 545 passed, 53 skipped (the DB suites — CI runs them) |
| Codemod leftovers | `text-[1x–3xpx]` → 0; `framer-motion` gone from `apps/customer/package.json`; `<Link><Button>` → 0; lockfile updated |
| Migration `20260905181500_is_postcode_covered.sql` | Predicate matches `20260904071917_assignment_match_signals.sql:125-140` clause for clause; roles named in revoke/grant; seed mirror present at `seed.sql` |
| Coverage gate | `NEXT_PUBLIC_COVERAGE_GATE` read in `postcode-gate.tsx:65`, `address-form.tsx:142`, `booking-service.ts:174`; CI sets `on`; default off. `/api/postcode` fails open (RPC error → `covered:false`, gate off → no block). RPC **not yet applied live** (`pg_proc` = 0) — fine while the gate is off; must be applied before anyone flips it |
| `/chat`, `/saved`, `promo-carousel.tsx` | Deleted from git (empty directories left on disk by Windows — harmless) |
| PR3 mechanics | `role="radiogroup"` ×3, `popstate` + `pushState`, `quoteBusy`, card `ready`/`change`, no `useSearchParams`, `initialStep` from server `page.tsx:134`, app-shell focus at `:82`, rails `tabIndex={0}` ×9 |
| PR5 structure | `HowItWorks`/`PromoCarousel` gone from home; `STEPS` exported and consumed by `why-us.tsx:3`; `[service]/page.tsx:11` still renders `HowItWorks`; header shows "All services" |
| axe | **Zero violations, all impacts, on all 14 public routes × 2 contexts** (soft-asserted, so it ran even where other steps failed) |

## Blocking — these make `a11y-perf` red

**B1 · The spec cannot log in.** `e2e/tests/quality.spec.ts:49-55` clicks `SEND OTP`, fills `6-digit code`, clicks `VERIFY & CONTINUE` — copied from the stale `customer.e2e.spec.ts:16-25`. The customer form's labels are `Send code` (`login-form.tsx:222`), `Enter code` (`:228`), `Verify and continue` (`:250`). Every authenticated-matrix step (7 routes + `/book/[id]`) and the card-step test fail before they start. Fix both specs.

**B2 · Sticky bars overlap the tab bar by 3px on every mobile route that has one.** Measured: `/services/cleaning/home-cleaning` → `section[617-751] x nav[605-664]`; the detail route → `div[535-608] x nav[605-664]`. At Playwright's iPhone 13 (390×664) the tab bar renders **59px** tall while `--tabbar-clearance` is `3.5rem` = 56px (`globals.css:57`). The constant is fragile by design. Fix by construction in `packages/ui/src/app-shell.tsx`: give the `<nav>` `style={{ height: 'var(--tabbar-clearance)' }}` and make `TabLink` cells `h-full` (drop the `min-h-12` + `py-1.5` stack at `:220` that lets content grow the bar). Separately inspect the subcategory `section` at 617–751: it is 134px tall and extends below the viewport — that is the cart summary's wrapper, not the 3px issue.

**B3 · Home over budget.** Guest desktop 1440: **5,787px** vs 5,500; guest mobile 390: **5,403px** vs 5,000. Category grid alone is 1,941px at 1440. Do not relax the budget: take `py-24` → `py-16` on the six desktop bands (≈ −380px) and `py-6` → `py-5` on mobile sections, or reduce the "Earn on your own schedule" globe section (526px) to a strip. Re-measure with the spec.

**B4 · Tap-target assertion is over-strict, and it hides the real hits.** It requires 44×44 on every `a`/`button`/`input`. That flags 33×44 "Chat" and 41×44 "Home" nav links (fine — WCAG 2.5.8 is 24×24 with an inline-text exception; height is the only thing that matters for text links) and the 20×20 `/browse` filter checkboxes (their `<label>` is the target). Split the rule in `quality.spec.ts:70-95`: text-bearing controls → height ≥ 44 and width ≥ 24; icon-only controls (no text content) → 44×44; native checkbox/radio → measure `closest('label')`. Then fix what remains, which is genuine: `legal-page.tsx:57-70` footer links are **195×20** (make them `min-h-11 inline-flex items-center`); "View all" pills are 42px (`category-grid.tsx:171`, `featured-services.tsx:75` → `min-h-11`); re-list `/services/chef-on-demand` (10 hits), `/login` (4–5), `/coming-soon` (3), `/offline` (3), `/about` (4), `/help` (4) after the split and fix or justify each.

**B5 · `scripts/cleanup-test-data.mjs` targets the wrong things.** `'15af8b95'` is a booking **UUID prefix**, not a short code — that booking's `short_code` is `CA381BE5` (my error in the plan, propagated). Both bookings are now `status = unmatched` (the system moved them from `pending_match`), cash, `provider_id` null, `wallet_applied_pence` 0 — so the assertion `status='pending_match'` refuses them. Change `BOOKING_CODES` to `['53998553','CA381BE5']` and accept `status in ('pending_match','unmatched')`. Reviews: the eight seed author ids match **zero** live rows; the four live reviews are all test accounts — `…3210` "Test User" (the "Test U." on the homepage), `…0003` "Seple" ×2, `…6789` (the **provider** account, reviewing). The script's no-op is correct; see O1.

## Owner decisions (Claude cannot make these)

- **O1 · Reviews.** Delete all four test-account reviews (home then shows the labelled sample set, never mixed) or keep them. Recommend delete — "Test U." on the homepage is the exact trust smell the audit scored.
- **O2 · `--apply`** for the two `unmatched` cash bookings after B5. Pre-approved in the plan as `pending_match`; confirming since the status changed.
- **O3 · `STRIPE_SECRET_KEY`** (test key) as a repo secret, or the card-step test stays a visible skip.
- **O4 · Coverage inventory:** live `provider_service_areas` = **2 patterns, one provider, any category: `700` and `SW1A`**. Gate stays off. `700` on a UK provider looks like an Indian PIN prefix — data hygiene, not this PR.

## Minor

- `apps/customer/next-env.d.ts` shows a local `.next` → `.next-dev` diff from the dev server. Never commit it.
- `lighthouserc.json` sets desktop `performance ≥ 0.9` as `error` from day one; the plan said PR7 sets that from measured medians. First CI run may be red on perf alone. Acceptable only if the medians are read and the threshold adjusted in this same branch — do not let a red gate land.
- No session links or agent attribution URLs in commits or PR bodies (owner rule).

## Re-verify after fixes

```
node scripts/design-lint.mjs
pnpm -r typecheck && pnpm exec vitest run
PLAYWRIGHT_HTML_OPEN=never pnpm exec playwright test --config e2e/playwright.quality.config.ts --grep-invert "auth|card step" --reporter=line
```
Public half must be **0 failed** locally (dev server on :3000 is acceptable for this; axe already passes there). The auth half and Lighthouse are proven by the `a11y-perf` job on the PR.

---

## Round 2 — verified, then landed through six red CI runs

Round-2 fixes verified locally: design-lint OK, typecheck 11/11, vitest 545 passed, quality spec 36 passed / 0 failed against the dev server. One reviewer fix on top: the tab bar's height must *include* the safe-area inset (`calc(var(--tabbar-clearance) + env(safe-area-inset-bottom))`) — with border-box sizing a 56px box minus a 34px home-indicator padding would leave 22px cells on a real iPhone, which emulators cannot show.

CI then went red six times before green. Every cause was harness, not product; the two exceptions were genuine site-wide a11y defects only Lighthouse's best-practice rules see (footer `h4` after `h2`; logo `alt` duplicating the wordmark). Full sequence and root causes are in the audit report's Re-score section. Structural lessons that outlive this PR:

- **Enumerating a gate is not running it.** `playwright test --list` counted 42 tests and was reported as green.
- **CI must seed the real catalogue.** `seed.sql` carries one placeholder SKU; without `scripts/seed-service-skus.mjs --check --allow-orphans` the quality gates score 404 pages.
- **Lighthouse's `perf` preset is performance-only.** Never use it for an accessibility gate.
- **Sentry `ContextLines` ships test source into the stack frame.** No needle-shaped literal may appear anywhere in `sentry-pipeline.test.ts`, comments included.
- **Pinned Playwright Chromium needs `--no-sandbox` for LHCI on GitHub runners** (Playwright passes it by default; chrome-launcher does not). Ephemeral runners only.
- **Measured mobile performance depends on the Chrome build.** The same pages scored 0.77–0.84 on the runner's system Chrome and 0.62–0.71 on pinned Chromium 1234. Thresholds were set from the pinned build the job actually uses.
