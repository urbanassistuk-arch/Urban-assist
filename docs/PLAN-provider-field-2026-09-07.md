<!--
  Execution brief for the Codex agent. Drafted 2026-09-07 from the owner's
  provider-app field-ergonomics critique. Same protocol as
  docs/PLAN-impeccable-5of5-2026-09-05.md — ONE PR AT A TIME, in order:

    "Read docs/PLAN-provider-field-2026-09-07.md. Execute PR<n> exactly as
     written: respect the 'Decisions already taken' and 'Repo gotchas' sections,
     branch from main, make CI green, open the PR with the acceptance evidence
     in the body, and stop. Do not start PR<n+1>."

  Claude reviews each PR against its acceptance list before the next one starts.

  STATUS 2026-09-09: ALL SEVEN PRs ARE MERGED — PR1 #126, PR2 #127, PR3 #128,
  PR4 #129, PR5 #130, PR7 #131, PR6 #132 (main @ 0c4232f). This brief is closed.
  The "As landed" notes under each PR are the record of where the landed code
  differs from the text; any follow-up work starts from those, not from the
  original steps.
-->

# Plan: Provider app field ergonomics — Codex execution brief

## Context

The owner's critique of Urban Assist Pro (`apps/provider`) is about field-worker
ergonomics: one-handed use, gloves, sunlight, basements with no signal, 60-second
dispatch decisions. Six problems: (1) availability toggle in the top-right stretch
zone, (2) sub-48px secondary targets, (3) offer sheet weights gross / commission / net
equally and shows straight-line distance without saying so, (4) card fatigue on home,
(5) low-contrast muted text and hairline borders outdoors, (6) zero offline resilience
for status transitions and the completion photo.

Evidence is `file:line` on `main` @ `da7ab32`. Three things the critique assumed that
the repo contradicts, and which shape the plan:

- **Net is already the largest money figure on the takeover** (`offer-card.tsx:162`,
  `text-lg`), but 18px is not hero-sized and it competes with the category heading and
  the countdown. The defect is hierarchy, not order. On `/offers/[id]` net gets no size
  bump at all (`offer-detail.tsx:154-170`; the largest text is the `text-2xl` heading).
- **The progress bar is wrong for cascade offers:** `offer-card.tsx:71,148` divide by
  `OFFER_TTL_SECONDS = 600` (`packages/utils/src/constants.ts:4`) while
  `supabase/functions/match-cascade/index.ts:21` uses a 90s window, so a 90s offer's bar
  starts at 15% and `aria-valuemax` is 6.7× the real window. `booking_offers` has no
  `ttl_seconds`; it has `offered_at` + `responds_by` (`packages/db/src/types/generated.ts:348-360`),
  which is the offer's own window.
- **Customer notes on the takeover are dead code:** `offer-card.tsx:191,194` read
  `b.customer_notes`; the column is `notes` (`generated.ts:589`) and neither feeding
  select (`app/(app)/page.tsx:44`, `dashboard.tsx:54`) requests it. `offer-detail.tsx:228`
  is correct via `OFFER_SELECT` (`lib/provider-data.ts:69`). No "access constraints" field
  exists anywhere — the critique's fourth data point has no source.

Coverage today: `scripts/design-lint.mjs:23` `ROOTS = ['apps/customer','packages/ui']`
(header `:12-15` says widen deliberately, measure first); `e2e/tests/quality.spec.ts:104`
is hardcoded to `APP_URLS.customer`; both `lighthouserc*.json` start the customer app;
CI `a11y-perf` (`.github/workflows/ci.yml:160-262`) is customer-only. The only
provider-specific CI step is the build matrix entry (`ci.yml:128-131`).
`e2e/tests/provider.e2e.spec.ts` is functional, local-only, never run in CI, and its
login selector (`:25` `getByLabel(/Mobile phone number/i)`) no longer matches the DOM
(`login-form.tsx:165` says "Mobile number", input is `#phone`, code input `#otp`).

## Decisions already taken by the owner (do not re-open)

1. **Light only.** The critique's concept images show charcoal dark screens with a green
   accent; rejected. No dark surfaces, no dark mode (`color-scheme: light` stays pinned at
   `packages/ui/src/globals.css:63`). Contrast hardening inside the incumbent Ink/Ember
   tokens: `text-muted` → `text-ink` for operational data (addresses, times, money);
   `text-amber` → `text-amber-deep` for warning text; hairline-bordered cards → tonal
   `bg-surface-sunk` blocks or `divide-y divide-hairline` rules; borderless sections.
   Labels/captions may stay muted; data may not.
2. **No routing API.** Distance stays haversine, labelled "straight line", plus a native
   maps deep link (`https://www.google.com/maps/dir/?api=1&destination=lat,lng&travelmode=driving`;
   `https://maps.apple.com/?daddr=lat,lng&dirflg=d` on iOS) so the real ETA comes from the
   native app. Distance Matrix / Directions API is out of scope.
3. **Offline in two PRs.** Foundations first (PR5: `/offline` route + SW navigate
   fallback copied from `apps/customer`, `navigator.onLine` banner, failed transitions keep
   the pending state with "Not saved — retry", client-side photo compression). Then a
   separate **last, optional** PR6: IndexedDB outbox replayed on `online`, server accepts
   `client_event_id` + `occurred_at`.
4. **Availability toggle** becomes a home-only docked bar above the tab bar using the
   existing `above-tabbar` utility (`packages/ui/src/globals.css:168-171`) and the
   `fixed inset-x-0 above-tabbar z-sticky` pattern from `offer-detail.tsx:254`. No AppShell
   API change (it has no dock/FAB slot — `app-shell.tsx:44-70`). Desktop keeps the toggle in
   the page header.
5. **Ponytail.** Smallest diff; reuse `Card`, `Switch`, `BottomSheet`, `buttonStyles`,
   `LinkButton`, `EmptyState`, `Skeleton*`, `toast` from `packages/ui`. `idb-keyval` is the
   only permitted new dependency (PR6 only). `Stat` is **not** a primitive — it is local to
   `dashboard.tsx:227-257` and is deleted in PR2.
6. **Gates first**, ratcheted at measured counts, green on day one.

## Principles for Codex

- **Gate before fix.** PR1 lands every measurement at today's counts. Later PRs ratchet
  **down** only in the files they touch; never land a red gate.
- **Meet a gate by changing what it measures, never by relabelling or excluding.** PR2
  shipped the docked bar as a `<nav>` because the density test excluded `NAV` by tag; the
  review reverted it to a `role="region"` and made the test exclude by position. If a gate
  is wrong, say so in the PR body and leave it red for the reviewer; do not widen an
  allowlist, an exclusion set, or a threshold to get past it.
- **The offer TTL machinery is delicate** (`docs/redesign-plan-2026-08.md:262`): the
  countdown effect, the expire POST, the stale-on-open guard and `respond()` in
  `offer-card.tsx:29-101` are untouched; only classes, the pct/valuemax denominator and
  the `notes` field change.
- Never add a base `min-h-*` to `buttonStyles` (`packages/ui/src/primitives.tsx:10-14`
  explains why). Never `select('*')`.
- Nothing new visually beyond what a workstream names. Ink/Ember tokens, existing type
  scale (`packages/ui/tailwind-preset.cjs:41-55`: `caption` 11, `meta` 12, `body-sm` 13,
  `body` 15, `title-xs` 18, `title-sm` 22, `title` 26, `display-sm` 30, `display` 36).
- Ink text on Ember CTAs (`variant="primary"` = `bg-accent text-on-accent`). On dark
  surfaces use `text-bg`, never `text-white`.

## Repo gotchas Codex must respect

- Everything in the customer brief's gotchas list still applies: no Python file patching;
  new migrations only, never edit applied ones; every new table/function is auto-granted
  to `anon` and `revoke ... from public` is a no-op — name the roles; local `next build`
  OOMs, verify in CI; Tailwind v4 `grid-cols-[2fr,3fr]` silently one-column — use
  underscores; `tap` never with `min-h-10/11`; design-lint scans comments; dev server
  output to a file, never `pnpm dev | grep`.
- **Vitest include is non-recursive for app libs**: `apps/**/lib/*.test.ts(x)` and
  `apps/**/app/api/**/*.test.ts` (`vitest.config.mts`). A test under
  `apps/provider/lib/foo/bar.test.ts` or `apps/provider/components/` silently never runs.
  `packages/**/*.test.ts` is recursive. **CI fails on any skipped test**
  (`ci.yml:106-118`) — never `it.skip` / `test.skip` in vitest.
- jsdom component tests need the `// @vitest-environment jsdom` docblock and the mocks in
  `apps/provider/lib/job-detail.test.tsx:38-70` (`@urban-assist/db/browser`, firebase
  chat/status clients, `next/navigation`).
- The provider service worker is **inert on `localhost`/`127.0.0.1`**
  (`apps/provider/public/sw.js:16`). SW behaviour can only be verified on the Vercel
  preview; CI verifies the banner and the route, not the fallback. `sw.js` IS registered
  (`app/providers.tsx:12` mounts `ServiceWorkerRegistrar` from `packages/ui`); the "never
  registered" text in `sw.js:4-6` is historical.
- `getByRole` ignores `display:none`, so a mobile-only (`lg:hidden`) and a desktop-only
  (`hidden lg:flex`) `Switch` with the same label do not trip Playwright strict mode. Do not
  render a third.
- Provider OTP: `447700900001` (national `7700900001`), OTP `123456`,
  `SEED.provider.id = a0000000-0000-4000-8000-000000000001` (`e2e/support/env.ts:37-42`),
  already `is_online=true` in seed. `profiles.is_online` is not client-writable
  (migration `202608020001`) — set it via `POST /api/online` or the service role. Log in
  once per Playwright project and reuse the context. Local `next build` needs Node 22.
- `AppShell` already moves focus to `#main-content` after client navigation
  (`packages/ui/src/app-shell.tsx:82`) — the provider spec asserts it from day one.
- The local lifecycle spec (`e2e/tests/provider.e2e.spec.ts`) is the owner's manual smoke
  test; PR1 fixes its login selector and PR4 updates its swipe-label selector. Keep it
  runnable.
- **`supabase/seed.sql:752` seeds a pending `booking_offers` row for provider 1.** In CI
  the home route `/` therefore ALWAYS mounts the offer takeover (`OfferCard`, a modal
  `<dialog>` that traps focus), and `/offers` always lists one live offer with a running
  countdown. Consequences: any Playwright test that needs focus or a clean DOM on `/` must
  decline the offer first or use another route (assertion 5 runs `/schedule` → `/earnings`
  for this reason); Lighthouse scores `/` and `/offers` with the takeover/row present, so
  their a11y misses are deterministic, not flaky. Do not delete the seed row to make a
  test pass — the local lifecycle spec depends on it.
- **The provider Lighthouse accessibility floor is FINAL at 1** (`lighthouserc.provider.json`
  and `.mobile.json`, both presets): every URL measured 1.0 after PR2 (earnings heading
  order) and PR3 (takeover `<dl>`, Accept button contrast, countdown contrast). Any PR that
  drops it is red; fix the cause, never the threshold. The Playwright axe allowlist
  (`e2e/quality-allowlist.provider.json`) has **2** entries left, both PR4
  (`/earnings` and `/account` `scrollable-region-focusable`); entries match on axe's target
  selector OR on the node's outer HTML, so name a class from the markup, never a positional
  selector. An entry is removed in the PR that fixes it, never earlier.
- **Tinted badges need a `-deeper` text token.** `amber-deep` on the 18 % amber tint over
  `--bg` blends to 4.44:1 (axe fail at 16 px); `--amber-deeper` (#705212, 6.05:1) exists
  for exactly this, mirroring `--success-deeper`. `Badge tone="warning"` already uses it —
  use the tone, never `tone="accent"` plus a text-colour override.
- Lighthouse authenticates with the cookies the quality spec writes to `e2e/.auth/provider.json`
  (gitignored) via `--collect.settings.extraHeaders`. This works; do not replace it.
- **OTP send is rate-limited (5 per 15 min per number).** `signInAsSeededProvider` reuses
  `e2e/.auth/provider.json` when it is under ten minutes old and only does a real OTP login
  when those cookies no longer land on `/`. Never add a describe that logs in from scratch;
  call the helper.
- **The mobile Playwright project runs with an iPhone user agent**, so `DirectionsLink`
  renders an Apple Maps href there. Assert `google.com/maps/dir/` OR `maps.apple.com/`.
- Never add Claude-Session / session links to commits or PRs.

---

## PR1 — Gates first (design-lint widened, provider quality spec, provider Lighthouse, CI job) — DONE (#126)

**As landed (differs from the text below in three places):**
1. `categories:accessibility` is `error, minScore 0.9` in both provider Lighthouse configs,
   not 1 — see the gotcha above. `_note` in each config records the per-URL medians.
2. `checkRoute`'s allowlist match also tests the node's outer HTML (axe's target
   selector for the `/earnings` scroll region was `.py-2`, which no sane allowlist names).
3. Assertion 5 navigates `/schedule` → `/earnings`, not `/` → `/schedule`, because of the
   seeded offer dialog.
Provider Lighthouse medians (3 runs per URL, pinned Chromium) are in the #126 body; PR7
sets perf/best-practices floors from them. Mobile perf: `/` 0.73, `/offers` 0.67,
`/jobs` 0.69, `/schedule` 0.71, `/earnings` 0.70, `/login` 0.85. Desktop perf 0.96–1.00.

### Files
- `scripts/design-lint.mjs`
- `e2e/support/quality-checks.ts` (new; extracted from `e2e/tests/quality.spec.ts`)
- `e2e/tests/quality.spec.ts` (imports the extracted helpers; behaviour identical)
- `e2e/tests/quality-provider.spec.ts` (new)
- `e2e/playwright.quality.provider.config.ts` (new)
- `e2e/support/fixtures.ts` (add `createAssignedBooking`)
- `e2e/tests/provider.e2e.spec.ts` (login selector fix only)
- `lighthouserc.provider.json`, `lighthouserc.provider.mobile.json` (new)
- `.github/workflows/ci.yml` (new job `a11y-perf-provider`; update the comment at `:48-50`)
- `package.json` (root script `e2e:quality:provider`)

### A1 · design-lint: per-pool thresholds
Additive; the customer pool keeps its map and its name:
```js
const THRESHOLDS_PROVIDER = { /* measured on main, see table */ };
const POOLS = {
  customer: { roots: ['apps/customer', 'packages/ui'], thresholds: THRESHOLDS },
  provider: { roots: ['apps/provider'],                 thresholds: THRESHOLDS_PROVIDER },
};
const poolOf = (f) => (f.replace(/\\/g, '/').startsWith('apps/provider/') ? 'provider' : 'customer');
```
`findings` becomes `{ customer: mk(), provider: mk() }`; every `findings.x.push` becomes
`findings[poolOf(file)].x.push`. `isNewRuleFile` (`:59-62`) and the `.ts` rawHex branch
(`:123`) accept `apps/provider/`. The report prints `provider/<rule>: n/threshold` per pool
and exits 1 if any pool is over. Update the header comment (`:12-15`): provider measured
2026-09-07, admin remains out. Add **no** provider entries to `RAW_HEX_EXCL` — ratchet
instead.

Measured 2026-09-07 by running a copy of the script with `ROOTS=['apps/provider']`.
**Codex re-runs the widened script and its numbers win:**

| Rule | provider today | where |
|---|---|---|
| `arbitraryTextSize` | **73** | 72× `text-[11px]` (→ `text-caption`), 1× `text-[16px]` (→ `text-base`). Heaviest: `invoice-view.tsx` 12, `offer-card.tsx` 6, `offer-detail.tsx` 6, `performance-view.tsx` 6 |
| `rawHex` | 2 | `app/login/loading.tsx:6`, `app/login/page.tsx:10` |
| `whiteOnInk` | 2 | `components/onboarding-client.tsx:275`, `components/weekly-earnings-chart.tsx:60` |
| `linkWrapsButton` | 6 | same-line `dashboard.tsx:161,172`; pairs `offers-list.tsx:95`, `offer-detail.tsx:332`, `schedule-client.tsx:268`, `onboarding/page.tsx:47` |
| `capsLiteral` | 9 | `job-detail-client.tsx:709,717` (`SWIPE TO …`), `login-form.tsx:209` (`SEND CODE`), 6 in `onboarding-client.tsx` |
| `offMenuShadow` | 10 | under customer's 27 |
| `tinyText`, `rounded3xl`, `rawGlobalZ`, `hardcodedTabbarClearance`, `googleFontsLink`, `tapWithSmallMinH` | 0 | |

### A2 · Provider quality spec — separate config + spec, shared helpers
Env-driven parameterisation is rejected: the customer spec's extra describes (Stripe card
step, postcode gate, page-height budget) are customer-only and would need guards
everywhere. Instead:
- Move `gotoRoute`, `checkRoute`, `loadAllowlist` from `quality.spec.ts:39-234` into
  `e2e/support/quality-checks.ts`. `checkRoute(page, baseUrl, route, allowlist)` gains
  `baseUrl`; `loadAllowlist(fileName = 'quality-allowlist.json')`. The customer spec passes
  `APP_URLS.customer` — zero behaviour change.
- `e2e/playwright.quality.provider.config.ts` = copy of `playwright.quality.config.ts`
  with `testMatch: /quality-provider\.spec\.ts/`, `webServer.command:
  'pnpm --filter @urban-assist/provider start'` (`apps/provider/package.json` binds
  `-p 3001`), `url: APP_URLS.provider`, html reporter `outputFolder:
  'playwright-report-provider'`. Same two projects (iPhone 13 on chromium, desktop
  1440×900).
- `quality-provider.spec.ts`:
  - `signInAsSeededProvider(page)`: wait for the React props marker on `#phone` (copy
    `quality.spec.ts:55-58`), `page.locator('#phone').fill(SEED.provider.phoneNational)`,
    `getByRole('button', { name: /send code/i })`, `page.locator('#otp').fill(TEST_OTP)`,
    `getByRole('button', { name: 'Verify and continue' })`,
    `toHaveURL(new RegExp(\`^${APP_URLS.provider}/?$\`))`. Then
    `context.storageState({ path: 'e2e/.auth/provider.json' })` (gitignore `e2e/.auth/`)
    — LHCI reuses it below.
  - `beforeAll`: `admin = serviceClient()`; `offered = await createOfferedBooking(admin)`;
    `assigned = await createAssignedBooking(admin)` (new fixture: same insert as
    `fixtures.ts:47-61` but `status: 'assigned'`, `provider_id: SEED.provider.id`,
    `matched_at: now`, slot +121 days so it never overlaps the offered one). `afterAll`:
    `deleteBooking` both.
  - Public routes: `['/login']`. Authenticated: `['/', '/offers', \`/offers/${offered.offerId}\`,
    '/jobs', \`/jobs/${assigned.bookingId}\`, '/schedule', '/earnings', '/services',
    '/account', '/notifications', '/settings']` — one login per project, `checkRoute` per
    route as `test.step` (idiom of `quality.spec.ts:245-258`).
  - Assertion 5 enabled: from `/` click nav link "Schedule",
    `expect.poll(() => document.activeElement?.id).toBe('main-content')`.
  - Allowlist file `e2e/quality-allowlist.provider.json`, each entry
    `{route, ruleId, selector, pr}`; must be empty by PR4.
- `provider.e2e.spec.ts:24-31`: replace the stale `getByLabel(/Mobile phone number/i)` /
  `/send.*otp/i` / `/verify/i` with the same `#phone` / `/send code/i` / `#otp` /
  `'Verify and continue'` selectors.

### A3 · Provider Lighthouse
- `lighthouserc.provider.json` / `.mobile.json`: copies of the customer files with
  `startServerCommand: pnpm --filter @urban-assist/provider start`, URLs on
  `127.0.0.1:3001`, `outputDir: .lighthouseci/provider-desktop|mobile`, `chromeFlags
  --no-sandbox` kept. PR1 asserts only `categories:accessibility = 1` (error) and
  `cumulative-layout-shift <= 0.05` (error); `performance` and `best-practices` are `warn`
  at 0.9 (recorded, not asserted — no provider baseline exists; `docs/perf/` is
  customer-only). PR7 sets final thresholds from PR1's medians.
- URLs: `/login` is the only public route. Authenticated URLs (`/`, `/offers`, `/jobs`,
  `/schedule`, `/earnings`) are collected by passing the session cookies as a header — no
  puppeteer, no new dependency: a CI step reads `e2e/.auth/provider.json` (written by the
  spec above), joins `cookies` into `name=value; …`, and runs `lhci autorun
  --config=lighthouserc.provider.json --collect.settings.extraHeaders='{"Cookie":"…"}'`.
  If this proves brittle within the PR, PR1 collects `/login` only, says so in the PR body,
  and the auth URLs move to PR7's acceptance.

### A4 · CI job `a11y-perf-provider`
Separate job (a matrix would drag the Stripe secrets and the customer catalogue-seed step
into the provider run). Step order is **load-bearing**, copied from `ci.yml:186-199`:
`supabase start` → **export credentials to `GITHUB_ENV`** (before the build —
`NEXT_PUBLIC_*` is inlined at build time) → `playwright install --with-deps chromium` →
`pnpm --filter @urban-assist/provider build` with `NODE_OPTIONS=--max-old-space-size=6144`
→ `pnpm exec playwright test --config e2e/playwright.quality.provider.config.ts` → the two
`lhci autorun` calls with `CHROME_PATH` exported as at `:243` → upload
`playwright-report-provider/` + `.lighthouseci/` (`include-hidden-files: true`) →
`supabase stop` (`if: always()`). `timeout-minutes: 35`. No
`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` / `NEXT_PUBLIC_CALL_BRIDGE_NUMBER` needed (the map iframe
degrades, the Call button hides). Root script
`"e2e:quality:provider": "playwright test --config e2e/playwright.quality.provider.config.ts"`.

### Must NOT change
Customer `a11y-perf` behaviour (its spec's assertions and route list are byte-identical
after the extraction); `THRESHOLDS` values for the customer pool; any app source under
`apps/provider` (PR1 is tooling only, except the e2e login selector).

### Acceptance (PR1)
- `pnpm design:lint` prints two pools; every provider rule at `n/n` with the measured
  numbers pasted in the PR body; exit 0.
- `a11y-perf-provider` green: 12 routes × 2 contexts pass overflow (hard) and report
  tap-target / sticky-overlap / axe results; any axe `serious`/`critical` node is in
  `quality-allowlist.provider.json` with a `pr` field; assertion 5 passes.
- Lighthouse a11y = 1 and CLS ≤ 0.05 on every collected URL; perf/BP medians for all
  (url × preset) pairs pasted in the PR body.
- Customer `a11y-perf` still green (proves the helper extraction is behaviour-neutral).
- `e2e/tests/provider.e2e.spec.ts` login step runs locally against `supabase start`
  (Codex pastes the first two lines of its output).

---

## PR2 — Home restructure + docked availability + Switch bugs — DONE (#127, 254e0d6)

**As landed:**
1. The docked bar is `<div role="region" aria-label="Availability">` (not a `<nav>`), and
   the home-density test excludes fixed/sticky elements by computed position, not `NAV`
   by tag. Home density at 390 is ≤ 2 under that rule.
2. `DirectionsLink` lives at `apps/provider/components/directions-link.tsx` and takes
   `lat`, `lng`, `variant`, `size`, `className`, `children` (defaults to "Directions");
   `mapsDirectionsHref(lat, lng, ua?)` at `lib/maps-link.ts`; `nextJob(jobs, now)` at
   `lib/next-job.ts`. PR3 and PR4 import these — do not reimplement.
3. `weekly-earnings-chart.tsx` keeps the `Card` primitive with `border-0 shadow-none
   bg-surface-sunk rounded-2xl` overrides; its title is an `h2`; tooltip is
   `text-caption`.
4. Provider design-lint pool after PR2: `arbitraryTextSize` 70, `whiteOnInk` 1,
   `linkWrapsButton` 4, `capsLiteral` 9, `rawHex` 2, `offMenuShadow` 10.
5. Lighthouse a11y: `/earnings` 1.0 on both presets; `/` 0.9 and `/offers` 0.97 remain
   (PR3). The floor stays 0.9 until PR4.
6. Not delivered and accepted by the owner: preview screenshots at 390/1440 and the
   manual realtime `offer.new` check (the takeover code path was untouched).

### Files
- `apps/provider/app/(app)/page.tsx`, `dashboard.tsx`, `loading.tsx`
- `apps/provider/components/weekly-earnings-chart.tsx`
- `apps/provider/components/directions-link.tsx` (new), `apps/provider/lib/maps-link.ts`
  (new), `apps/provider/lib/next-job.ts` (new)
- `e2e/tests/quality-provider.spec.ts` (home density assertion)

### B1 · Data (`page.tsx`)
- Delete the `provider_services` query (`:34`) and the `servicesCount` prop (`:89`);
  `layout.tsx:83` already redirects when it is 0, so the card at `dashboard.tsx:166-174`
  is unreachable.
- `jobsToday` select (`:37`): `address:addresses(line1,postcode,lat,lng)` — the hero
  needs coordinates for the deep link.

### B2 · Tree (`dashboard.tsx`), top to bottom
1. **Header**: greeting `h1` left; right side `hidden lg:flex items-center gap-2` with the
   label + `Switch` (desktop keeps the header placement).
2. **Hero** (tonal, borderless): `<section className="rounded-2xl bg-surface-sunk p-5">`;
   caption "Today" (`font-mono-utility text-caption uppercase tracking-wider text-muted`);
   earnings `font-mono-utility text-display-sm font-extrabold tabular-nums text-ink`; then
   a `Link href={/jobs/${next.id}}` row "Next job" with category + `ukDateTime` and
   line1/postcode, all `text-ink`; right side
   `<DirectionsLink lat lng size="sm" variant="outline">Directions</DirectionsLink>`.
   `nextJob(jobsToday, now)` (pure, `lib/next-job.ts`): an active job
   (`on_the_way`/`arrived`/`in_progress`) first, else the earliest `assigned` with
   `scheduled_at >= now`, else the earliest overdue `assigned`, else null → one line
   "No more jobs today" in `text-ink`.
3. **Metric ribbon**: `<dl className="grid grid-cols-3 divide-x divide-hairline">`, cells
   `px-3 text-center`; values `font-mono-utility text-title-xs font-bold tabular-nums
   text-ink`; Completion / Accept rate / Rating (numeral + `RatingStars showValue={false}`,
   `rating_count` in caption). No card, no border.
4. **Pending offers row**: `Link href="/offers"` as `tap flex items-center justify-between
   border-y border-hairline py-3` — "1 offer waiting" / "No offers waiting" in `text-ink
   font-semibold` + `ArrowRight01Icon`. Replaces the "New Requests" `Stat`.
5. **Weekly chart** stays; in `weekly-earnings-chart.tsx:35` drop `border border-hairline
   shadow-card`, use `bg-surface-sunk`; tooltip `:60` `text-white` → `text-bg`
   (whiteOnInk −1); the title at `:37` becomes an `h2` (same classes) — it is an `h3`
   under an `h1` on `/earnings` and is the only Lighthouse `heading-order` miss.
   `/earnings` inherits the same tonal look — intended.
6. **KYC block** (`:152-164`): `<div className="rounded-2xl bg-amber/10 p-4">`, heading
   `text-amber-deep font-semibold`, body `text-ink`,
   `<LinkButton href="/onboarding" size="sm">Continue</LinkButton>` (linkWrapsButton −2
   with the deleted services card).
7. `OfferCard` mount unchanged (`:176`).
8. **Schedule**: `<ul className="divide-y divide-hairline">`, each
   `<li><Link className="tap flex items-center gap-3 py-3">` — no `Card`; time + address
   `text-body-sm text-ink`; short code stays `text-muted`; amount `font-mono-utility
   text-title-xs font-bold tabular-nums text-ink`; `Badge` unchanged. `EmptyState` stays for
   the empty case (one bordered element is acceptable).
9. **Docked bar** (mobile): `<div className="fixed inset-x-0 above-tabbar z-sticky flex
   items-center justify-between border-t border-hairline bg-white px-4 py-3 lg:hidden">`
   — pattern from `offer-detail.tsx:254`; left `text-ink font-semibold` "Online — receiving
   offers" / "Offline"; right the same `Switch` props. Root wrapper gets `pb-24 lg:pb-0` so
   the last row clears the bar.
10. Delete the local `Stat` component.

### B3 · Switch bugs (`dashboard.tsx:74-87,100`)
- `const res = await fetch('/api/online', …); if (!res.ok) { toast('Could not change your
  status', 'error'); return; }` inside `try/finally` so `toggling` resets;
  `setOnline(next)` and `postCurrentLocation()` only on success (`toast` is exported from
  `packages/ui/src/toast.tsx:31`; `Toaster` is already mounted in `app/providers.tsx:11`).
- Label reads the optimistic state: `const shown = toggling ? !online : online` and both
  labels (header + dock) use `shown`, matching `Switch`'s `displayChecked`
  (`primitives.tsx:99`). No primitive change.

### B4 · `DirectionsLink` + `mapsDirectionsHref`
`lib/maps-link.ts`: `mapsDirectionsHref(lat, lng, ua)` →
`https://maps.apple.com/?daddr=${lat},${lng}&dirflg=d` when `/iPhone|iPad|iPod/.test(ua)`,
else `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`.
`components/directions-link.tsx` (client): renders `<a target="_blank" rel="noopener"
className={cn(buttonStyles({variant,size}), className)}>` with the Google href on first
render and swaps to Apple in `useEffect` (UA-dependent markup on the server would be a
hydration mismatch). Reused by PR3 and PR4.

### B5 · `loading.tsx` mirrors the new tree
Header (greeting skeleton + `hidden lg:block` pill) → hero block (`rounded-2xl
bg-surface-sunk p-5` with two `Skeleton` lines) → three inline skeleton cells in a
`grid-cols-3 divide-x divide-hairline` → one row skeleton → chart skeleton (tonal) → three
`ListItemSkeleton`. Remove the second 2-col grid (`:19-27`).

### Must NOT change
`/api/online` route; `postCurrentLocation`; the realtime `notifications` channel
(`:40-72`) — adding `offered_at` + `notes` to its select is PR3's job; `OfferCard` mount;
`layout.tsx`; `AppShell`.

### Tests (vitest, directly under `apps/provider/lib/`)
- `next-job.test.ts`: active beats later-assigned; earliest upcoming; overdue fallback;
  null on empty/completed-only.
- `maps-link.test.ts`: iOS UA → apple URL; other → google URL with `destination=lat,lng`.
- `dashboard.test.tsx` (jsdom, mocks as `job-detail.test.tsx:38-70`): (a) `/api/online`
  500 → label still "Offline", `toast` called, aria-checked unchanged after settle; (b)
  while the fetch is pending the visible label reads the optimistic state; (c) "Set up your
  services" absent; (d) hero Directions `href` contains `destination=51.5,-0.1` for the
  fixture job.
- Playwright (`quality-provider.spec.ts`, new describe "home density"): on `/` at mobile,
  count elements ≥ 240px wide with a solid ≥ 1px border-top, excluding `nav`, `header`,
  inputs, buttons, `[role=switch]` → **≤ 2** (was 9 on an empty schedule); the docked bar
  and the tab bar do not overlap (covered by the sticky-overlap step).

### Acceptance (PR2)
Provider pool: `linkWrapsButton` −2, `whiteOnInk` −1, `arbitraryTextSize` reduced by every
`text-[11px]` the diff touches (`dashboard.tsx` 2 → 0); Lighthouse a11y on `/earnings`
= 1.0 on both presets (paste the medians from the `a11y-perf-provider` artifact) — the
0.9 floor stays until PR4; home density ≤ 2 at 390;
`getByRole('switch', { name: /Accept job offers/i })` resolves to exactly one element at
both viewports; local lifecycle spec's toggle step still passes; screenshots of `/` at 390
and 1440 attached; the offer takeover still opens from a realtime `offer.new` (manual:
insert a `booking_offers` row via the local admin client while `/` is open).

---

## PR3 — Offer takeover, offers list, offer detail (money hierarchy, real window, notes, maps, stacked actions) — DONE (#128)

**As landed:**
1. `offerWindowSeconds(offer)` is in `lib/provider-data.ts`; `buzz()` is in `lib/haptics.ts`
   (PR4 imports it). Both feeding selects carry `offered_at` and `notes`.
2. The offer-detail countdown badge is `<Badge tone="warning">`, and that tone's text is
   the new `text-amber-deeper` (see the gotcha). Do not reintroduce `tone="accent"` with a
   text override.
3. `e2e/quality-allowlist.provider.json` has 2 entries left (both PR4). Both provider
   Lighthouse configs already assert `categories:accessibility` `minScore: 1`, measured 1.0
   on every URL and preset in run 34223941730 — PR4's D5 no longer touches the configs.
4. The quality spec's sign-in helper reuses saved cookies (OTP rate limit) and the
   "Open in Maps" assertion accepts the Apple Maps href on the iPhone project.
5. Provider design-lint pool after PR3: `arbitraryTextSize` 56, `linkWrapsButton` 2,
   `whiteOnInk` 1, `capsLiteral` 9, `rawHex` 2, `offMenuShadow` 10.
6. Not delivered and accepted: the "bar at ≈100 % on open" screenshot (the unit test on
   `aria-valuemax` covers the same denominator) and the keyboard Tab-order recording (DOM
   order is asserted in `offer-card.test.tsx`).

### Files
- `apps/provider/app/(app)/offer-card.tsx`, `page.tsx` (`:44` select), `dashboard.tsx`
  (`:54` select)
- `apps/provider/app/(app)/offers/offers-list.tsx`, `offers/[id]/offer-detail.tsx`
- `apps/provider/lib/provider-data.ts` (+ `offerWindowSeconds`),
  `apps/provider/lib/haptics.ts` (new; `buzz` moved from `offer-card.tsx:24-26`)

### C1 · Selects
Both feeding selects add `offered_at` at the offer level and `notes` inside
`booking:bookings(...)`: `page.tsx:44`, `dashboard.tsx:54`.

### C2 · Window from the offer row
`offerWindowSeconds(offer)` in `provider-data.ts`:
`round((Date.parse(responds_by) − Date.parse(offered_at)) / 1000)`, clamped ≥ 1; falls
back to `OFFER_TTL_SECONDS` when `offered_at` is missing. `offer-card.tsx:71`
`pct = secsLeft / windowSecs * 100`; `:148` `aria-valuemax={windowSecs}`.
`OFFER_TTL_SECONDS` stays exported and unchanged in `packages/utils/src/constants.ts`.

### C3 · Takeover (`offer-card.tsx`) — light surface, net as hero
- Header `:126-139`: replace `bg-ink … text-bg` with `bg-surface-sunk px-5 py-4 text-ink`;
  countdown `:132` → `font-mono-utility text-title-xs font-bold tabular-nums
  text-amber-deep` with the clock icon; keep `aria-live="off"` and the sr-only suffix.
  Progress track/fill classes unchanged.
- Hero: label "You earn" (`font-mono-utility text-caption uppercase tracking-wider
  text-muted`), numeral `font-mono-utility text-display-sm font-extrabold tabular-nums
  text-ink`, one meta line `text-body-sm text-ink`: `{pence(gross)} job ·
  {commissionNote(bps)}`.
- Details `dl` with rule dividers (`divide-y divide-hairline`, no bordered box): Service,
  When (`text-ink`), Where (`text-ink`), Distance: `~{miles} straight line` +
  `<DirectionsLink size="sm" variant="outline">Open in Maps</DirectionsLink>` when coords
  exist.
- Notes: `b.notes` (`:191,194`); tonal `bg-surface-sunk` block, text `text-ink`.
- Buttons `:201-220` → `<div className="mt-6 flex flex-col gap-2">`: Accept first,
  `variant="primary" size="block" font-semibold`; Decline below, `variant="outline"
  size="block"`. `buzz()` on successful accept **and** on successful decline (after
  `res.ok`, inside `respond`). `active:scale-[0.98]` already in the base.
- `text-[11px]` × 6 → `text-caption`.

### C4 · List (`offers-list.tsx`)
`:184` net → `font-mono-utility text-title-xs font-bold tabular-nums text-ink`; `:187`
meta → `text-caption text-ink`; `:154,156` date/address → `text-ink`; distance → `· ~{miles}
straight line`; countdown `:197` `text-accent-deep` → `text-amber-deep`; `:95-97` →
`LinkButton`. `text-[11px]` × 2 → `text-caption`.

### C5 · Detail (`offer-detail.tsx`)
Earnings card `:148-181`: first line is the hero numeral (`font-mono-utility
text-display-sm font-extrabold tabular-nums text-ink` under "You receive"), then the two
breakdown rows in `text-body-sm` (`text-ink` values; commission `text-danger` kept);
"Where" `:194` → `~{distance} straight line` + `DirectionsLink` "Open in Maps"; countdown
badge `:130-135` text → `text-amber-deep`; sticky actions `:309-325` → stacked, Accept
`primary size="block"` first, Decline `outline size="block"`; `:332-334` → `LinkButton`.
`text-[11px]` × 6 → `text-caption`.

### Must NOT change
`offer-card.tsx:29-69` (countdown, expire POST, `initiallyStale`), `respond()` `:73-101`,
`BottomSheet` props `:116-123`; `PATCH /api/offers/[id]`, `respondToOffer`,
`claim_booking_for_provider` (newest def `202608170001_security_audit_round5_fixes.sql:356`);
`OFFER_TTL_SECONDS`; the map iframe in `offer-detail.tsx:197-209`; decline reasons.

### Tests
- `provider-data.test.ts` (+3): `offerWindowSeconds` = 90 for a 90s cascade row, = 600 for
  a 10-minute row, falls back when `offered_at` is absent.
- `offer-card.test.tsx` (jsdom, new, under `apps/provider/lib/`): `aria-valuemax` equals
  the row's window; `notes` renders and `customer_notes` does not; Accept precedes Decline
  in DOM order and both have `w-full`; `navigator.vibrate` (stubbed) called once after a
  200 accept and once after a 200 decline; not called on a 409.
- Playwright: `quality-provider.spec.ts` already covers `/offers/[id]` (fixture offer); add
  an assertion that "straight line" text and an "Open in Maps" link with `href` starting
  `https://www.google.com/maps/dir/` exist on the fixture offer page.

### Acceptance (PR3)
Provider `arbitraryTextSize` −14 (offer-card 6, offer-detail 6, offers-list 2);
`linkWrapsButton` −2 (pairs); the three PR3 entries are deleted from
`e2e/quality-allowlist.provider.json` (`/` color-contrast `.bg-success`, `/` definition-list
`dl`, `/offers` color-contrast `.text-accent-deep`) and the spec is still green without
them; Lighthouse a11y on `/` and `/offers` = 1.0 on both presets (paste the medians); tap-target step reports zero sub-44 on `/offers` and
`/offers/[id]`; a fixture offer created with `responds_by = offered_at + 90s` shows the bar
at ≈100% on open (Codex screenshot); local lifecycle spec's `getByRole('button', { name:
'Accept job' })` still resolves; keyboard: Tab order Accept → Decline.

---

## PR4 — Job screen (directions, haptics, motion-safe, contrast, sentence-case labels) — DONE (#129)

**As landed:**
1. `e2e/quality-allowlist.provider.json` is `[]`; the scroll regions at
   `earnings-client.tsx:144` and `account-client.tsx:357,379` carry `tabIndex={0}` + an
   `aria-label`. Any new axe hit is red — fix the cause.
2. `buzz()` fires in `SwipeToConfirm.confirm()` on gesture completion (before the PATCH
   resolves), as written. PR6's queued path inherits that — no second buzz on replay.
3. The quality spec has a reduced-motion describe that presses Enter on the swipe handle
   against a fresh `createAssignedBooking` fixture and waits for the **"Swipe to mark
   arrived"** control (the status change), not a timeline label. PR5's offline test should
   copy that shape: assert the next control or the Badge, never text that is always on
   screen. The `/jobs/[id]` matrix step also asserts the Directions link href.
4. Provider design-lint pool after PR4: `arbitraryTextSize` 52, `capsLiteral` 7,
   `linkWrapsButton` 2, `whiteOnInk` 1, `rawHex` 2, `offMenuShadow` 10.
5. Not delivered and accepted: the local lifecycle spec run (`pnpm e2e`, needs Docker);
   its swipe selector was updated to `'Swipe to start route'` and CI's reduced-motion test
   exercises the same path.

### Files
- `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
- `apps/provider/lib/haptics.ts` (from PR3)
- `e2e/tests/provider.e2e.spec.ts` (`:56` swipe label selector)

### D1 · Directions beside Call (`:665-674`)
`<DirectionsLink lat={jobLat} lng={jobLng} size="sm" variant="outline">Directions
</DirectionsLink>` rendered whenever coords exist (not gated on contact-open — driving there
is allowed from `assigned`). Call anchor gains `aria-label="Call customer"` (icon-only
target).

### D2 · SwipeToConfirm (`:80-191`)
`buzz()` inside `confirm()` after `onConfirm()`; handle class `transition-transform
duration-75` → `motion-safe:transition-transform motion-safe:duration-75` (the global clamp
at `globals.css:298` already zeroes durations; this is the explicit belt); labels
`'SWIPE TO START ROUTE'` / `'SWIPE TO MARK ARRIVED'` → `'Swipe to start route'` /
`'Swipe to mark arrived'` (capsLiteral −2) and `provider.e2e.spec.ts:56` →
`getByText('Swipe to start route')`. Track / 80% threshold / keyboard path untouched.

### D3 · Secondary targets
`Button` already carries `tap` in its base (`primitives.tsx:20`), so Send (`:973`), Keep
job / Confirm cancel (`:825-846`) and Confirm cash (`:876`) are 48px tall today; PR1's gate
confirms it. The change is legibility: drop the `text-xs` / `py-1.5` overrides on those four
so they render at the base `text-sm`; chat input `:968` `py-1.5 text-xs` → `py-2.5 text-sm`.

### D4 · Contrast pass (operational data → ink; arbitrary sizes → tokens)
`:862` "Method: …" → `text-ink`; `:883` → `text-caption text-ink`; `:696`, `:948`
`text-[11px]` → `text-caption`; keep descriptive captions muted (`:660,:677,:857,:896`).
Customer info / payment / chat `Card`s keep their borders (job-screen density is not the
complaint); no card removal here.

### D5 · Empty the axe allowlist
Delete the two remaining entries from `e2e/quality-allowlist.provider.json` (`/earnings`
and `/account` `scrollable-region-focusable`) — fix the cause, not the symptom: the
`overflow-y-auto` regions at `earnings-client.tsx:144` and `account-client.tsx:357,379`
get `tabIndex={0}` + an `aria-label`, so keyboard users can scroll them. The allowlist file
must then be `[]`. The Lighthouse accessibility floor is already at its final `minScore: 1`
(landed in PR3) — do not touch the `lighthouserc.provider*.json` files in this PR.

### Must NOT change
`updateStatus` `:405-462` and its error mapping; `uploadCompletion` `:491-514` (PR5 touches
it); OTP step `:722-752`; the `h-[calc(100dvh-4rem)]` shell `:579`; Firestore/realtime
subscriptions; `PATCH /api/jobs/[id]/status`.

### Tests
- `job-detail.test.tsx` (+3): Directions link `href` contains `destination=51.5,-0.1` for
  the fixture; pressing Enter on the swipe handle with a 200 fetch stub calls
  `navigator.vibrate`; the handle's `className` contains `motion-safe:transition-transform`.
- Playwright: `/jobs/[id]` already in the matrix; tap-target step must report zero sub-44
  and the axe step zero `serious`/`critical` with **no** allowlist entries for this route.

### Acceptance (PR4)
`capsLiteral` −2, `arbitraryTextSize` −4 (job-detail-client 4 → 0);
`quality-allowlist.provider.json` is `[]`; `a11y-perf-provider` green with
`categories:accessibility` at `minScore: 1` on both presets; local lifecycle spec passes end
to end against `supabase start` (Codex pastes the `list` reporter output); reduced-motion
emulation (`page.emulateMedia({ reducedMotion: 'reduce' })`) still lets the keyboard path
confirm.

---

## PR5 — Offline foundations (route, SW fallback, banner, retry, photo compression) — DONE (#130)

**As landed:**
1. `apps/provider/middleware.ts` has a `PUBLIC_PATHS` set (`/login`, `/offline`). It was
   protecting everything but `/login`, so `/offline` redirected to `/login`: the SW
   precache would have stored the login page under the `/offline` key and the public-route
   axe check of `/offline` was really checking `/login`. Any future auth-free route goes
   in that set.
2. Network-failure detection is `isNetworkError(e)` at the top of `job-detail-client.tsx`
   (`!navigator.onLine || e instanceof TypeError`); the last failed action lives in
   `lastActionRef` (`{ kind: 'status', nextStatus, startCode, cancellationReason } |
   { kind: 'complete' }`), and the Retry button re-invokes `updateStatus` /
   `uploadCompletion`. PR6 enqueues from exactly that branch — do not add a second
   detection path.
3. The banner is `<p role="status" aria-label="Offline status">` with `text-amber-deeper`;
   the offline test selects it with `getByRole('status', { name: /offline/i })`, and the
   "Not saved" alert with `getByRole('alert').filter({ hasText: /Not saved/i })` — Next.js
   mounts its own `role="alert"` route announcer, so a bare alert locator is a strict-mode
   violation. PR6's queued-state test must use the same scoping.
4. `sw.js` is cache `urban-assist-provider-v4`: precaches `/offline` on install (not in
   dev), navigations are network-first with the cached `/offline` only on a real network
   failure, everything else unchanged.
5. `compressImage` (`lib/compress-image.ts`) returns the original file below 600 KB or on
   any failure; PR6 stores the compressed Blob it produces.
6. Lint counts unchanged from PR4 (`arbitraryTextSize` 52, `capsLiteral` 7).
7. Not delivered and accepted: the Vercel-preview recording of the SW fallback (cannot be
   proven on `127.0.0.1`) and the storage-object size of a compressed 4 MB upload; the
   unit tests cover `fitWithin` and the fallbacks.

### Files
- `apps/provider/app/offline/page.tsx`, `offline-actions.tsx` (new; copy of
  `apps/customer/app/offline/*`)
- `apps/provider/public/sw.js` (navigate fallback from `apps/customer/public/sw.js:19-28,50-57`;
  `CACHE` → `urban-assist-provider-v4`)
- `apps/provider/components/offline-banner.tsx` (new), `apps/provider/app/(app)/layout.tsx`
  (mount it above `{children}`)
- `apps/provider/lib/compress-image.ts` (new)
- `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` (retry state; compression in
  `uploadCompletion`)
- `e2e/tests/quality-provider.spec.ts` (`/offline` in public routes; offline banner test)

### E1 · Route + SW
Copy the customer page verbatim (auth-free, static; `OfflineActions` "Try again" + "Back to
home"). In `sw.js`: `OFFLINE_URL = '/offline'`, precache on `install` when `!DEV`,
`mode === 'navigate'` → `fetch(req).catch(() => caches.match(OFFLINE_URL))`. Everything
else network-only as today (documents/RSC/API never cached — personal data).

### E2 · Banner
`useSyncExternalStore` over `navigator.onLine` with `online`/`offline` listeners (server
snapshot `true`). Renders `null` when online; otherwise an in-flow block (**not** fixed —
keeps the sticky-overlap gate quiet): `<p role="status" className="rounded-xl bg-amber/10
px-4 py-3 text-body-sm font-semibold text-amber-deeper">You're offline — job updates will
not save until you reconnect.</p>`. `text-amber-deeper`, not `-deep`: amber-deep on an
amber tint over `--bg` is 4.4–4.6:1 (the PR3 badge lesson); `-deeper` clears 6:1.

### E3 · Failed transitions keep pending state + retry (`job-detail-client.tsx`)
In `updateStatus` `catch`: when the failure is a network failure (`!navigator.onLine` or
`e instanceof TypeError`), set `actionError` to `"Not saved — check your connection."` and
store `lastAction = { nextStatus, startCode, cancellationReason }` in a ref; render a
`Button size="sm" variant="outline"` "Retry" next to the alert that re-invokes
`updateStatus(...lastAction)`. Booking status is never mutated on failure (already true —
`setBooking` is inside the success path, `:432` after PR4); the swipe handle already resets
when `busy` flips back (the effect at `:156`). Same treatment in `uploadCompletion` (`:494`).
Note `buzz()` already fires in `SwipeToConfirm.confirm()` on gesture completion (PR4) —
do not add a second buzz on retry.

### E4 · Photo compression
`compressImage(file, { maxEdge: 1600, quality: 0.8, minBytes: 600_000 })`: return the
original when `file.size < minBytes` or on any failure; else `createImageBitmap(file)` →
canvas (the draw at `components/onboarding-client.tsx:145-151`) sized by
`fitWithin(w, h, maxEdge)` → `toBlob('image/jpeg', quality)` → `new File([blob],
name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' })`. `uploadCompletion` awaits it
before `form.set('photo', …)`; progress copy "Compressing photo…" then "Uploading completion
report…". Server cap (10MB, `complete/route.ts:5-6`) unchanged.

### Must NOT change
`ServiceWorkerRegistrar`; SW rules for documents/RSC/API (network-only);
`/api/jobs/[id]/complete`; `updateStatus` success path.

### Tests
- `compress-image.test.ts`: `fitWithin` (landscape/portrait/no-upscale); returns the
  original below `minBytes`; returns the original when a stubbed `createImageBitmap` rejects.
- `offline-banner.test.tsx` (jsdom, under `apps/provider/lib/`): `navigator.onLine=false`
  → `role="status"` present; dispatch `online` → gone.
- `job-detail.test.tsx` (+2): fetch rejects with `TypeError` → status Badge unchanged,
  "Not saved" alert + Retry visible; Retry re-issues a PATCH with the identical body.
- Playwright (`quality-provider.spec.ts`): `/offline` added to the public matrix; new
  describe with **its own** `createAssignedBooking` fixture and `afterAll` delete (copy the
  shape of the PR4 "reduced-motion swipe" describe — never reuse the matrix fixture, never
  "restore" state). On `/jobs/[id]`: `context.setOffline(true)` → `role="status"` banner
  visible; press Enter on the swipe handle → `role="alert"` "Not saved" visible **and** the
  "Swipe to start route" control still present (proves no optimistic mutation);
  `setOffline(false)` → click Retry → the "Swipe to mark arrived" control appears (proves
  the PATCH landed). Assert controls or the Badge, never text that is always on screen.
  Sign in through `signInAsSeededProvider` only (OTP rate limit).

### Acceptance (PR5)
CI green including the offline Playwright test; `/offline` passes axe/overflow at both
contexts; Codex attaches a Vercel-preview recording (DevTools "Offline" → navigate → the
`/offline` page is served by the SW — cannot be proven on `127.0.0.1`); a 4MB JPEG
completion photo uploads as ≤ 600KB (Codex pastes the storage object size from the local
bucket).

---

## PR6 — Outbox: queued status transitions + completion, replayed on `online` — DONE (#132)

**As landed:**
1. Queue: `apps/provider/lib/outbox.ts` — `createOutbox(store)` with `enqueue / list /
   remove / replay(send)`; default store is one idb-keyval key `job-outbox`, degrading to
   an empty no-op store when `indexedDB` is absent (jsdom, locked-down profiles). Events on
   `window`: `outbox:changed`, `outbox:applied`, `outbox:rejected` (detail `{ booking_id }`).
2. Replayer: `components/outbox-replayer.tsx` (mounted in `(app)/layout.tsx` next to the
   banner) replays on mount, `online`, and `visibilitychange` → visible; `sendOutboxEntry`
   maps 200 → applied / `duplicate: true` → duplicate / fetch throw → network / any other
   answer → rejected. A rejection toasts "This job moved on — refreshed".
3. Server: `provider_job_events` (migration `20260909020000`, service-role only, mirrored
   in `seed.sql`, `generated.ts` hand-edited). Both job routes take `client_event_id` +
   `occurred_at`; a claimed id answers the current booking (named columns) with
   `{ duplicate: true }` and no side effects; the claim is inserted after success, errors
   swallowed. `clampOccurredAt` lives in `@urban-assist/domain/job-status` (window −24h /
   +2min) and `updateJobStatus` takes `occurredAt` for every timestamp column.
4. Job screen: the `isNetworkError` branch of `updateStatus` / `uploadCompletion` now
   enqueues (PR5's Retry button and `lastActionRef` are gone — answered errors still show
   the alert); a "Queued — sends when online" `Badge tone="warning"` renders beside the
   status badge in **both** headers (mobile drawer + desktop), restored from the queue on
   reload; `outbox:applied` / `outbox:rejected` for this booking re-read
   `BOOKING_SYNC_COLUMNS` from the browser client. The banner shows the queued count.
5. Tests as written, plus: the Playwright offline test pins its own precondition
   (`update status='on_the_way', arrived_at=null` + delete the booking's claims) instead
   of trusting order, and selects the pill with `.filter({ visible: true }).first()` — the
   other instance is `display:none` at the current viewport. Expect **1** claim after the
   replay.
6. Gotchas hit: `job-detail-client.tsx` has mixed line endings, so multi-line
   `perl -0` patches silently skip — use exact-string edits; `pnpm typecheck` rewrites
   `apps/provider/next-env.d.ts` (`.next-dev` ↔ `.next`) — never commit that churn.

### Files
- `supabase/migrations/<ts>_provider_job_events.sql` (new), `supabase/seed.sql` re-grant
  block (mirror every revoke — the seed re-grants DML after migrations),
  `packages/db/src/types/generated.ts` (regenerate),
  `packages/db/src/provider-job-events.db.test.ts` (new)
- `packages/domain/src/bookings/job-status.ts` (+ `clampOccurredAt`) and `.test.ts`;
  `packages/domain/src/bookings/services/booking-service.ts:720-765` (`occurredAt`)
- `apps/provider/app/api/jobs/[id]/status/route.ts`, `apps/provider/app/api/jobs/[id]/complete/route.ts`
- `apps/provider/lib/outbox.ts` (new), `apps/provider/components/outbox-replayer.tsx`
  (new), `apps/provider/app/(app)/layout.tsx` (mount), `components/offline-banner.tsx`
  (queued count)
- `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
- `apps/provider/package.json` (`idb-keyval` — approved; raw IndexedDB Blob-safe
  read-modify-write exceeds the 60-line bar)

### F1 · Server contract
- Idempotency store — minimal new table, service-role only (pattern of
  `202608070002_stripe_webhook_events.sql`). There is no `booking_status_history` table
  (history lives in Firestore via `appendBookingStatus`), so nothing existing fits:
```sql
create table public.provider_job_events (
  client_event_id uuid primary key,
  booking_id  uuid not null references public.bookings(id) on delete cascade,
  provider_id uuid not null references public.profiles(id) on delete cascade,
  status text not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index provider_job_events_booking_idx on public.provider_job_events (booking_id, received_at desc);
alter table public.provider_job_events enable row level security;
revoke all on table public.provider_job_events from public, anon, authenticated;
grant select, insert on table public.provider_job_events to service_role;
```
- `Schema` in `status/route.ts:8-15` gains `client_event_id: z.string().uuid().optional()`,
  `occurred_at: z.string().datetime().optional()`. Flow: if `client_event_id` exists in the
  table → return the current booking (named columns) with `{ duplicate: true }`, 200, no
  side effects. Otherwise run today's path with `occurredAt: clampOccurredAt(occurred_at,
  now)` (window `[now − 24h, now + 2min]`, else `now`), and on success insert the claim
  (best effort; the CAS at `booking-service.ts:746-753` already prevents a double apply, so
  claim-after-success is safe and a failed update never poisons the key). `updateJobStatus`
  uses `occurredAt` for `arrived_at` / `started_at` / `cancelled_at` only. `/complete` gets
  the same two form fields and the same check/claim; `completed_at = occurredAt`.
- Conflict semantics unchanged: a queued event that no longer applies returns 400
  `invalid_status_transition`, 403 `forbidden`, or the OTP errors.

### F2 · Client queue (`lib/outbox.ts`)
Single `idb-keyval` key `job-outbox` holding `Entry[]`:
`{ id: uuid (= client_event_id), booking_id, kind: 'status' | 'complete', status?,
start_code?, cancellation_reason?, notes?, photo?: Blob, occurred_at: ISO, created_at }`.
API: `enqueue(entry)`, `list()`, `remove(id)`, `replay(send)` where
`send(entry) => Promise<'applied' | 'duplicate' | { kind: 'network' } | { kind: 'rejected', error }>`
is injected so the queue is testable without fetch. Replay is FIFO **per booking**: on
`applied`/`duplicate` remove and continue; on `network` stop everything (keep all); on
`rejected` remove that entry **and every later entry for the same booking**, and report
`{ booking_id, error }`. Triggers (`outbox-replayer.tsx`, renders null, mounted in the app
layout): mount, `window` `online`, `visibilitychange` → visible. After a replay it
dispatches `window.dispatchEvent(new CustomEvent('outbox:applied', { detail: { booking_id } }))`
and, for rejections, `toast('This job moved on — refreshed', 'info')`.

### F3 · UI: queued vs saved (`job-detail-client.tsx`)
- `updateStatus`: on network failure (PR5's detection) → `enqueue` with `occurred_at =
  now`, then `setBooking(cur => ({ ...cur, status: nextStatus, queued: true }))`. Same for
  `uploadCompletion` with the compressed Blob.
- The header `Badge` shows the local status; when `booking.queued` a second pill
  `bg-amber/10 text-amber-deep` "Queued — sends when online" sits beside it; `JobTimeline`
  unchanged. The next `SwipeToConfirm` stays enabled (entries are ordered per booking).
- On `outbox:applied` for this booking → `router.refresh()`; the server row now carries
  the status so `queued` clears. On a rejection toast the same refresh shows the true state.
- Banner copy becomes "You're offline — N job updates will be sent when you reconnect"
  (N from `list()`); PR5's Retry button remains for online-but-failed requests (5xx).

### Must NOT change
`JOB_STATUS_TRANSITIONS`; the CAS predicate; `appendBookingStatus` / notifications
inserts; `matched_at`; the accept path; `sw.js`.

### Tests
- `packages/db/src/provider-job-events.db.test.ts` (harness of the existing `*.db.test.ts`
  suites; runs in the CI `test` job): service role inserts; `authenticated` client cannot
  `select` or `insert` (RLS + no grant); duplicate `client_event_id` → `23505`.
- `packages/domain/src/bookings/job-status.test.ts`: `clampOccurredAt` (inside window →
  kept; future beyond 2min → now; older than 24h → now; invalid → now).
- `apps/provider/lib/outbox.test.ts` (in-memory store adapter injected): FIFO per booking;
  `network` halts and preserves; `rejected` drops the entry and its successors for that
  booking only; `duplicate` counts as applied.
- Playwright (`quality-provider.spec.ts`, last describe): using `page.request` (shares the
  logged-in cookies) `PATCH /api/jobs/{assigned}/status` `{status:'on_the_way',
  client_event_id: X, occurred_at: T}` twice → first 200 `status: on_the_way`, second 200
  `duplicate: true`; DB row (admin client) has one status change and `arrived_at` null.
  Then UI: `setOffline(true)` → Enter on the swipe → "Queued" pill; `setOffline(false)` →
  `expect.poll` Badge "Arrived" and DB `arrived_at` equals the queued `occurred_at` (±1s).

### Acceptance (PR6)
DB test green with the no-skips gate; the migration names roles and touches no applied
migration; seed.sql mirrors the revokes; API duplicate test green; the offline→online replay
test green; `select count(*) from provider_job_events` on the local stack after the spec =
the number of replayed events; no `select('*')` introduced; `idb-keyval` is the only
dependency change and appears only in `apps/provider/package.json`.

---

## PR7 — Provider type-scale ratchet to zero + final Lighthouse thresholds — DONE (#131)

**As landed:** `scripts/codemod-text-scale.mjs` takes roots as arguments
(`node scripts/codemod-text-scale.mjs apps/provider`); 52 replacements in 20 files (51×
`text-[11px]` → `text-caption`, 1× `text-[16px]` → `text-base`); the two login
`bg-[#F9F9F9]` literals became `bg-bg`; provider pool `arbitraryTextSize` **0**, `rawHex`
**0** (remaining non-zero: `offMenuShadow` 10, `whiteOnInk` 1, `linkWrapsButton` 2,
`capsLiteral` 7 — all outside this brief's screens). Final Lighthouse floors from run
34270510842: desktop performance and best-practices `error ≥ 0.9` (medians 0.98–1.00 /
0.93–0.96); mobile performance `error ≥ 0.70` (lowest median 0.73 on `/`, minus 0.03),
best-practices `warn ≥ 0.9`; accessibility `error = 1` on both. Raising the mobile floor
means shrinking the shared client bundle, not editing the number.

**Original text (for the record):**

Run the existing `scripts/codemod-text-scale.mjs` over `apps/provider` (its `ROOTS` at
`:25` is customer-only — add the root or pass it; the map is prefix-preserving and
pixel-identical for every value in it; the customer run touched 392 sites with no layout
change), set `THRESHOLDS_PROVIDER.arbitraryTextSize = 0`, and fix the two `rawHex` hits in
`login/page.tsx` / `login/loading.tsx` with tokens. If PR1's Cookie-header Lighthouse
collection was deferred, land it here. Set perf/BP thresholds from PR1's medians (same rule
as the customer PR7: measured median minus 0.03 as `error`, 0.9 as `warn`). Acceptance:
provider pool `arbitraryTextSize` 0, `rawHex` 0; quality spec results unchanged;
screenshots of `/`, `/offers/[id]`, `/jobs/[id]` before/after with "no visual diff".

## Which PRs are skippable

- **PR6 (outbox)** is optional by the owner's framing; PR5 alone gives honest offline
  behaviour (nothing silently lost, explicit retry). Ship PR6 only if field reports show
  providers actually swipe in dead zones.
- **PR7** is optional housekeeping.
- **PR4** could fold into PR3 to save a review cycle, but it edits the swipe control the
  local lifecycle spec depends on, so separate is the default.
- PR1, PR2, PR3, PR5 are the core and are ordered by dependency (PR2 creates
  `DirectionsLink` used by PR3/PR4; PR5's network-failure detection is reused by PR6).

## Verification — Claude's review protocol

Per PR: read the diff; run `node scripts/design-lint.mjs` and `pnpm exec vitest run
apps/provider packages/domain packages/utils` locally (DB suites in CI); inspect the
`a11y-perf-provider` artifacts (Playwright HTML report + `.lighthouseci/provider-*`); open
the Vercel provider preview as iPhone 13 and 1440 with the bypass header and re-run the
field probes: sub-44 targets, fixed/sticky geometry, the docked bar vs tab bar,
bordered-container count on `/`, money hierarchy on the three offer surfaces (largest
numeral is net), "straight line" wording, and reduced-motion swipe. PR5 additionally gets
the DevTools-offline SW check on the preview; PR6 gets the duplicate-event API call by hand.

## Out of scope (say no if Codex proposes them)

Any routing/ETA/traffic API or Distance Matrix call; dark mode or dark surfaces; a
background GPS loop or `watchPosition`; an AppShell dock/FAB slot; changing
`OFFER_TTL_SECONDS` or the cascade's 90s; touching `respondToOffer`,
`claim_booking_for_provider`, the Firestore mirror or notifications; provider
onboarding/register/training/performance/invoice screens (their lint counts stay at the
ratchet); customer/admin apps; a `docs/DESIGN-provider.md` (this brief records the rules);
editing applied migrations; push/sound for new offers; Background Sync API (the `online`
event is the replay trigger).
