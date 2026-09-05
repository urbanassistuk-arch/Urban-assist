<!--
  Execution brief for the Codex agent. Approved by the owner on 2026-09-05.
  Source of truth for the seven PRs below; Claude reviews each PR against the
  acceptance criteria written here and re-scores the audit at the end.

  How to run it with Codex — ONE PR AT A TIME, in order:
    "Read docs/PLAN-impeccable-5of5-2026-09-05.md. Execute PR<n> exactly as
     written: respect the 'Repo gotchas' and 'Decisions already taken' sections,
     branch from main, make CI green, open the PR with the acceptance evidence
     in the body, and stop. Do not start PR<n+1>."
  After each PR, Claude reviews before the next one starts.
-->

# Plan: Customer app to 5/5 on every audit area — Codex execution brief

## Context

`docs/UX-AUDIT-2026-09-05-customer.md` scored the customer app **3.2/5** across twelve areas (A–L). PR #116 (`88987e1`) fixed all 60 findings and the guest booking E2E passed on the preview, but the scorecard was never re-baselined — the HTML report still shows pre-fix scores, and most areas genuinely remain at 3–4 because the fixes closed *defects* without adding the *gates* (tests, lint rules, CI jobs, measured renders) and the *structural* changes a 5 requires.

Goal: every area A–L at **5/5 = production-impeccable, proven by a gate**, not by opinion. Codex executes this brief in seven PRs; Claude reviews each against the acceptance criteria and re-scores at the end.

Post-#116 residual state was measured before writing this (all evidence below is `file:line` on `main` @ `5f37dcc`):

| Area | Now | What still blocks a 5 |
|---|---|---|
| A Visual system | 4 | ~400 arbitrary `text-[Npx]` literals (111×11px, 79×12, 73×13, 41×14, 25×15…), hex in `why-us-reasons.ts`, 13 `text-white` on `bg-ink` |
| B Hierarchy | 3 | Desktop home ~6,800px with `HowItWorks` and `WhyUs` back-to-back plus a 2-slide `PromoCarousel` that repeats Why-us; mobile has 14 sections incl. two adjacent service rails |
| C Interaction | 3 | No Stripe mount skeleton (`book-flow.tsx:997-1003`), no `card.on('change')`, submit not disabled during `/api/quote` (`:236-264`, `:1081`), slot grid is buttons with `aria-pressed` not a radiogroup (`:831-861`), no focus move after route change, ~15 `<Link><Button>` nestings |
| D Booking conversion | 3 | Step not in URL (`:120`), **no coverage check anywhere** — any UK postcode books and only `get_assignment_candidates` knows there is no provider; confirmation has no "what next" |
| E Trust | 4 | Seed "Test User" reviews on live home, two test bookings, `Reviews ({reviews.length})` vs `rating_count` (`provider-profile-client.tsx:70,167`), `/accessibility` claims axe runs on every route — it does not |
| F Content | 4 | `% OFF` on orphan `/saved` (`saved/page.tsx:54`); no lint guarding casing |
| G Navigation IA | 3 | "Services" + "Browse" both in header; `/chat` is a dead redirect route; `/saved` has zero inbound links |
| H Accessibility | 3 | No axe anywhere; no rail is keyboard-scrollable (`tabIndex` absent on every `overflow-x-auto`); result counts have no `aria-live`; notifications skeleton never resolves for a null user (`notifications/page.tsx:49`) |
| I Responsive | 4 | No automated viewport sweep; 320px audit was a verdict table, never re-run |
| J States | 4 | No "not covered" state; promo Apply has no busy state; `addAddon` cap failure is silent |
| K Perf | 4 | No Lighthouse gate; `framer-motion` shipped for one gradient card (`gradient-card.tsx:5`); home DOM length |
| L Consistency | 4 | Lint has 6 rules; none cover text sizes, hex, white-on-ink, Link>Button, caps literals, `tap`+`min-h` |

## Decisions already taken by the owner (do not re-open)

1. **Home:** drop `PromoCarousel`; fold `HowItWorks` into the `WhyUs` band as a 3-step strip above the four cards. Same fold on mobile (`HowItWorks` → strip inside `WhyUsCarousel` section).
2. **IA:** rename header "Browse" → "All services". Keep both routes, no redirects.
3. **CI:** add `@axe-core/playwright` + `@lhci/cli` as a gating job.
4. **Live data:** cancel test bookings `#53998553` and `#15af8b95`; delete reviews authored by the seed "Test User" customers, via a one-off service-role script.

## Principles for Codex

- **Ponytail.** Smallest diff that makes the gate green. No new abstractions for one call site. Reuse what exists (listed per workstream).
- **Gate before fix.** PR1 lands every measurement with thresholds equal to *today's* counts (ratchet), so it is green on day one. Later PRs ratchet to 0. Never land a red gate.
- **Zero visual change unless the workstream says otherwise.** The type-scale codemod is a pixel-identical rename; the home restructure is the only intentional layout change.
- **Preserve the incumbent design language** (Ink/Marine/Ember tokens, `packages/ui` primitives, `docs/DESIGN-customer.md`). Nothing new visually.

## Repo gotchas Codex must respect (each has burned a prior session)

- Never patch files with Python `read_text/write_text` — corrupts encoding; typecheck passes, `next build` fails.
- Never `select('*')` on Supabase tables; name columns. Never edit an applied migration; new migrations only. Every new function/table is auto-granted to `anon`: `revoke ... from public` is a no-op — name the roles.
- Local `next build` OOMs on this box — verify builds in CI only.
- Tailwind v4: `grid-cols-[2fr,3fr]` is silently one column — use underscores.
- `tap` (48px floor) must never be paired with `min-h-10`/`min-h-11`; the later class wins.
- Ink text on Ember CTAs (`text-on-accent`); white on `bg-accent` is banned. On dark surfaces use `text-bg`, never `text-white`.
- `scripts/design-lint.mjs` scans **comments** — never write a raw `z-40`-style value next to "sticky"/"fixed" in prose.
- Icon-library swaps need a `use client` sweep and a bundle diff.
- Dev server: never `pnpm dev | grep`; redirect to a file and poll. Homepage data caches 300s.
- Home is UA-sniffed: mobile checks need an iPhone user-agent (`devices['iPhone 13']`), not a narrow viewport. iPad UA also gets the mobile tree.
- Customer test OTP users: `447700900003` (customer, OTP `123456`) — works against the local `supabase start` stack too. OTP is rate-limited 5/15 min per number: log in once, save `storageState`, reuse.
- Every PR: branch → CI green (typecheck/lint incl. design-lint, DB tests with the no-skips gate, three app builds, and from PR1 the new `a11y-perf` job) → squash merge.

---

## PR1 — Gates first (L, H, I, K tooling) — ratcheted at today's values, green on landing

**L1 · `scripts/design-lint.mjs` — six new rules.** Same shape as the existing six (regex per line, `THRESHOLDS` map, exit 1 when over). Set each threshold to the count the rule reports on `main` today; comment the ratchet target (0).

| Rule | Regex (per line, `.tsx` under `apps/customer` + `packages/ui/src`) | Ratchet to |
|---|---|---|
| `arbitraryTextSize` | `text-\[(1[1-9]\|2[0-9]\|3[0-9])(\.5)?px\]` — 4x/5x/6x hero display sizes are allowed literals | 0 after PR2 |
| `rawHex` | `#[0-9A-Fa-f]{6}\b` after stripping `//…` and `{/* … */}` comments; excluded files: `globals.css`, `service-image.tsx` (stripes), `global-error.tsx`, `footer.tsx` (documented scoped palette), `app/layout.tsx` (`themeColor` must be hex), `lib/services-data.ts` + `lib/catalog.ts` + `[service]/page.tsx` (category `color` **data**, 6-digit-hex constraint by design), `*.test.*`. Today ≈ 12 hits in 6 files after exclusions | 0 after PR2 |
| `whiteOnInk` | `bg-ink[^"'\`]*text-white\|text-white[^"'\`]*bg-ink` — today **14** | 0 after PR2 |
| `linkWrapsButton` | `<Link[^>]*>\s*<Button` on the line, **or** a line ending in `<Link …>` whose next non-blank line starts with `<Button` (every multi-line case today has the opening tag on its own line). Dedupe so a same-line hit is not also counted as a pair. Today **15** (3 same-line + 12 pairs) | 0 after PR2 |
| `capsLiteral` | Must also see **inside string/template literals** — the only live hit (`saved/page.tsx:54` `` `${…}% OFF` ``) is not a JSX text node. Regex: `(^\|[>'"\`\s])[A-Z][A-Z0-9]*( [A-Z0-9%!&]{2,})+(?=[<'"\`\s$])`; allowlist is **whole-token** (`VAT DPA GBP UK FAQ OTP ID AC GDPR SW1A`), never substring (a substring filter on `ID`/`AC` would hide `PAID`/`ACCOUNT`). Today 1 | 0 after PR5 |
| `tapWithSmallMinH` | `\btap\b[^"'\`]*min-h-(10\|11)\b` — today **12** | 0 after PR3 |

**H1 · axe + I1 · viewport sweep + K1 · Lighthouse — one Playwright spec, one CI job.**
- Add devDeps at root: `@axe-core/playwright` (peer `playwright-core >=1`, compatible with the installed `@playwright/test@1.62.1`; `axe-core@4.13` is already in the lockfile via `eslint-plugin-jsx-a11y`), `@lhci/cli`.
- **Do not reuse `e2e/playwright.config.ts`** — it boots three `webServer`s (customer, provider, admin) and a `globalSetup` that bootstraps an admin user; a customer-only job would pay for three builds or fail on the missing provider/admin `.next`. Add `e2e/playwright.quality.config.ts` with one `webServer` (`pnpm --filter @urban-assist/customer start`, `url: APP_URLS.customer`, `reuseExistingServer`), no `globalSetup`, and run with `--config e2e/playwright.quality.config.ts`. There is no `storageState` infrastructure: log in inline the way `e2e/tests/customer.e2e.spec.ts:16-25` does, once per worker, and reuse the context.
- New `e2e/tests/quality.spec.ts`. For each route in the matrix below, for each context in `{ devices['iPhone 13'], desktop 1440×900 }`:
  1. `scrollWidth <= innerWidth` (no horizontal overflow).
  2. Every visible `a, button, input, select, [role=button], [role=radio]` has a bounding box ≥ 44×44 — allowlist: the sr-only skip link, inline text links inside `<p>`/`<li>` of legal pages, the 40×40 footer icon buttons if any remain.
  3. No two `position: fixed|sticky` elements overlap vertically (compare `getBoundingClientRect` pairs; the header band and tab bar are the known pair that must not intersect).
  4. `new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()` → **zero** violations of impact `serious` or `critical`; `moderate`/`minor` reported, not failed (ratchet later).
  5. After one client-side navigation (click the first primary nav link), `document.activeElement === document.getElementById('main-content')` — **skip in PR1, enable in PR3** when C5 lands.
- Route matrix. Public: `/`, `/services`, `/browse`, `/services/cleaning`, `/services/cleaning/home-cleaning`, `/services/cleaning/home-cleaning/regular-house-cleaning`, `/services/chef-on-demand`, `/login`, `/coming-soon?postcode=ZZ991AA`, `/help`, `/about`, `/terms`, `/offline`, `/this-does-not-exist`. Authenticated (via one OTP login against the local stack, saved `storageState`): `/cart`, `/book/<first active sku id from the local DB>`, `/bookings`, `/messages`, `/account`, `/referrals`, `/notifications`.
- Lighthouse: `lighthouserc.json` with `collect.url` = home, `/services`, `/browse`, the detail route, `/services/chef-on-demand`; `settings.preset: 'desktop'` and a second mobile run; `numberOfRuns: 3`; assertions on the **median**. **PR1 asserts only** `categories:accessibility` = 1 (error) and `cumulative-layout-shift` ≤ 0.05 (error). Performance and best-practices are **recorded, not asserted** in PR1: the committed baseline (`docs/perf/baseline-2026-08-23/baseline.md:63-66`) measured mobile `/` at **0.54** (TBT 11.9 s, LCP 4.6 s, ~1.2 MB client JS on `/layout`), so any perf threshold set now would be either red or fiction. PR7 sets thresholds from PR1's measured medians.
- New CI job `a11y-perf` in `.github/workflows/ci.yml`, `timeout-minutes: 40` (5 URLs × 2 presets × 3 runs = 30 Lighthouse runs + a 21-route × 2-context axe matrix + a build). Step order is **load-bearing**: `NEXT_PUBLIC_*` is inlined at build time and `readPublicEnv()` (`packages/db/src/env.ts:9`) throws at request time, so `/` SSRs 500 if the env export happens after the build. Sequence: `supabase start` → `Export local Supabase credentials` (copy both steps from the `test` job) → `pnpm exec playwright install --with-deps chromium` → `pnpm --filter @urban-assist/customer build` with `NODE_OPTIONS=--max-old-space-size=6144` → `pnpm exec playwright test --config e2e/playwright.quality.config.ts` (its `webServer` runs `next start`) → `pnpm exec lhci autorun`. `apps/customer/.env` is untracked; `NEXT_PUBLIC_APP_URL` has a fallback; Sentry needs nothing. Upload the Playwright report + `.lighthouseci` as artifacts.
- **Stripe in CI:** `cardEnabled={Boolean(process.env.STRIPE_SECRET_KEY)}` (`book/[serviceId]/page.tsx:128`) — without a key the card step never mounts. Add the Stripe **test** secret key as a repo secret `STRIPE_SECRET_KEY` for this job (owner action — Codex requests it in the PR); the spec's card-step assertions (PR3 C1) `test.skip(!process.env.STRIPE_SECRET_KEY, …)` so a missing secret degrades to a visible skip in the Playwright report, never a false green.
- Add `"e2e:quality"` root script.

**Acceptance (PR1):** CI green with the new job present; `design-lint` prints the six new rules at their current counts (14 / 15 / 12 / 1 / ~12 / ~400); `quality.spec.ts` runs the full matrix at both contexts with zero serious/critical axe violations **or** a committed `e2e/quality-allowlist.json` listing each remaining `{route, ruleId, selector}` with the PR number that will remove it (must be empty by PR7). Lighthouse a11y = 1 and CLS ≤ 0.05 on all five URLs; the measured perf/best-practices medians for all 10 (url × preset) pairs are pasted into the PR body — PR7 works from those numbers.

---

## PR2 — Visual system + consistency (A, L) — pixel-identical

**A1 · Type-scale tokens.** In `packages/ui/tailwind-preset.cjs` add `fontSize` **without line-height** (so the codemod cannot shift layout):
```
caption: '11px', meta: '12px', 'body-sm': '13px', body: '15px', lead: '17px',
'title-xs': '18px', 'title-sm': '22px', title: '26px', 'display-sm': '30px', display: '36px', 'display-lg': '58px'
```
Also add `title-md: '28px'` and `display-xs: '32px'` (both in real use). Leave Tailwind's own `text-xs`(12)/`text-sm`(14)/`text-base`(16)/`text-xl`(20)/`text-2xl`(24) untouched — existing uses stay valid. Tailwind v4 accepts plain-string `fontSize` entries through the `@config '../tailwind.config.js'` bridge (`apps/customer/app/globals.css:6`), exactly like the preset's existing `borderRadius`/`screens`; no utility-name collisions (no colour is named title/body/caption/meta/lead/display; `fontFamily.body/display` emit `font-*`).
Codemod (`scripts/codemod-text-scale.mjs`, run once, kept under `scripts/` with a header): exact string replace, prefix-preserving (`lg:text-[58px]` → `lg:text-display-lg`, `hover:`/`sm:` likewise; template-literal and `cn()` uses are still literal strings, so plain replace works):
`11→caption · 12→meta · 13→body-sm · 15→body · 17→lead · 18→title-xs · 22→title-sm · 26→title · 28→title-md · 30→display-sm · 32→display-xs · 36→display · 58→display-lg · 14→text-sm · 16→text-base · 20→text-xl · 24→text-2xl`.
Three values have **no pixel-identical target** and are the only intentional visual deltas in this PR — list them by file in the PR body with before/after screenshots: `text-[23px]` ×3 → `title-sm` (22), `text-[12.5px]` → `meta` (12), `text-[34px]` ×3 (+`sm:` ×2) → `display-xs` (32). `42/44/52/64px` hero literals stay (the lint regex does not flag 4x/5x/6x). **Do not touch `packages/ui/src/globals.css`.** Update `docs/DESIGN-customer.md` §type with the token table.
**A2 · Hex out of code.** `components/why-us-reasons.ts` `badgeColor: '#D9A441'` → `badgeTone: 'amber' | 'muted' | 'brand' | 'success'`; `GradientCard` resolves tone → `rgb(var(--amber))` etc. Stripe element styles at **three** sites — `book-flow.tsx:329,331`, `bookings/[id]/booking-detail.tsx:330-332`, `rating-prompt.tsx:56-57` — read `--ink`/`--muted` via `getComputedStyle(document.documentElement).getPropertyValue(...)` once, in `lib/stripe-appearance.ts`. `review-avatar.tsx` `bg-[#FFF3EF]`/`bg-[#EEF5F9]` → the existing `bg-ember-50`/`bg-marine-50` tokens. Category `color` data stays hex (excluded by the rule).
**A3 · Category art guard.** All 14 category slugs already have `-card` art and are in `CARD_SLUGS`. `hasServiceCard` is already exported from `@urban-assist/ui`; add one assertion to the existing `apps/customer/lib/service-media.test.ts`: every `SERVICE_CATEGORIES[].slug` satisfies `hasServiceCard`. The text-tile fallback stays for future categories.
**A4 · `text-white` on ink → `text-bg`** at the 14 same-line sites (e.g. `book-flow.tsx:808,845`, `chef-on-demand/book/book-form.tsx:12`) and any parent-dark cases the lint's same-line regex misses that Codex finds by reading.
**L2 · Link>Button.** `ButtonLike` in `overlay.tsx:380-401` is a **private `<button>`**, not a link — do not reuse it. Instead: export `buttonStyles` (the cva at `primitives.tsx:8`, currently unexported) and add `LinkButton` (`next/link` + `buttonStyles`, same `variant`/`size` props) to `primitives.tsx`. Use it at all 15 sites (`success/page.tsx:150-162`, `bookings/page.tsx:89,118-124`, `booking-detail.tsx:500,824`, `cart/page.tsx:82`, `help-client.tsx:228`, `messages-client.tsx:188`, `reviews-client.tsx:130`, `not-found.tsx:19-20`, `saved/page.tsx:33` — the last one is deleted in PR5).
**L3 · One rating formatter.** `formatRating(n)` → `toFixed(1)` in `packages/utils/src/format.ts`; use in `components/services/provider-profile-client.tsx` and `subcategory-client.tsx:510` (currently `toFixed(2)`).
Ratchet `arbitraryTextSize`, `rawHex`, `whiteOnInk`, `linkWrapsButton` to **0**.

**Acceptance (PR2):** design-lint at 0 for the four rules; `grep -rc "text-\[1[1-9]px\]" apps/customer packages/ui/src` → 0; Playwright `quality.spec.ts` unchanged results (proves pixel-identity indirectly — plus Codex attaches before/after screenshots of `/`, `/browse`, `/book/[id]` at 390 and 1440 from the preview and states "no visual diff"); typecheck/lint/tests green.

---

## PR3 — Booking interaction + accessibility mechanics (C, H, J)

All in `apps/customer/app/(dashboard)/book/[serviceId]/book-flow.tsx` unless noted.
**C1 · Stripe mount state.** While `paymentSecret` is set and the card element has not fired `ready`, render the `Skeleton` primitive (`packages/ui/src/skeletons.tsx`) with `aria-busy="true"` and text "Loading secure card form…"; on `card.on('ready')` swap to the element. Add `card.on('change', e => setCardState({complete: e.complete, error: e.error?.message ?? null}))`; show the error inline under the element with `role="alert"`; disable Pay until `complete`.
**C2 · Quote in flight.** `quoteBusy` state around the `/api/quote` fetch; Confirm/Pay `disabled={submitting || quoteBusy || …}`; sticky total shows "Updating price…" (muted) instead of the amount while busy. Never let the amount change while a button is enabled.
**C3 · Slot grid semantics.** Date chips and time windows become `role="radiogroup"` (labelled by the existing "Pick a date & window" heading) containing `role="radio" aria-checked` buttons with roving `tabIndex` (0 on the selected, −1 on others; ArrowLeft/Right/Up/Down move and select; Home/End). Copy the address radiogroup pattern already at `:707`. Keep the visible "Today" cue.
**C4 · Step in URL.** The real type is `WizardStep = 'address' | 'schedule' | 'confirm'` (`book-flow.tsx:82`) — use those names: `?step=address|schedule|confirm`. **Do not add `useSearchParams`** (it forces a Suspense boundary the route does not have). Read `searchParams.step` in the server `page.tsx` (already `force-dynamic`) and pass `initialStep` to `BookFlow`. The mount-restore effect (`:155-172`) currently calls `setStep(saved.step)` unconditionally and sets `resumed` — change it so the sessionStorage step applies **only when there is no URL step**, otherwise the "we kept your place" banner shows spuriously. Mirror step changes with `window.history.pushState` (forward) / `replaceState` (restore), and add a `popstate` listener so browser Back returns to the previous step instead of leaving the wizard. Unknown/invalid step → `address`.
**C5 · Focus after client navigation.** In `packages/ui/src/app-shell.tsx`: `useEffect` on `pathname` that, after the first render, calls `document.getElementById('main-content')?.focus({ preventScroll: true })`. Enable assertion 5 in `quality.spec.ts`.
**C7 · "View details" duplication** (`subcategory-client.tsx:408-416`, `:460-465`): mobile `<summary>` → "What's included"; add the same `View details` `<Link href={detailUrl}>` for mobile (visible below the summary). One label, one destination.
**H2 · Rails + live regions.** Every horizontal `overflow-x-auto` rail gets `tabIndex={0}` + `aria-label` (`featured-services.tsx:84`, `mobile-home.tsx:142,213,264,413,563`, `chef-showcase.tsx:140`, `catalog-client.tsx:68,246`, `browse-client.tsx:167`, `subcategory-client.tsx:223,257`). Result-count `<p>` gets `aria-live="polite"` (`catalog-client.tsx:242`, `subcategory-client.tsx:276`, `browse-client.tsx:141,288`).
**H5 / J2 · Notifications** (`notifications/page.tsx`): `setLoading(false)` before the `if (!user) return` at `:49` and `:86`; render the existing empty state for a null user; realtime channel gets `filter: \`profile_id=eq.${user.id}\`` on both INSERT and UPDATE (`:63-77`). While in that block, replace the `.select('*')` at `:52` with named columns (repo rule).
**J2 · Silent failures.** Promo "Apply" gets a `busy` state + disabled while verifying; `addAddon === false` → `toast.error('You can add up to 10 add-ons from the same category.')` (`recommended-addons.tsx:70`).
**L4 · `tap`+`min-h`** → remove the `min-h-10/11` at every site the lint reports; ratchet `tapWithSmallMinH` to 0.

**Acceptance (PR3):** `quality.spec.ts` assertion 5 passes on all routes; axe on `/book/[id]` at both contexts reports zero violations of any impact for the slot grid and (when `STRIPE_SECRET_KEY` is set) the card step; browser Back from `?step=confirm` lands on `?step=schedule` with state intact; keyboard-only walk (Codex records it in the PR: Tab/Arrow/Enter sequence) completes address → schedule → pay-with-cash → success; `/notifications` renders the empty state within 2s for a fresh user; design-lint `tapWithSmallMinH` = 0.

---

## PR4 — Coverage: the missing "where" check (D, J) — the one schema change

The data already exists: `public.provider_service_areas(postcode_pattern, …)` (`supabase/migrations/202607210001_admin_roles_audit_assignment.sql:376-389`) is used only inside `get_assignment_candidates` (`:598-600`: `t.postcode like upper(replace(psa.postcode_pattern,' ','')) || '%'`). Customers can book anywhere and only learn there is no provider after the fact.

**D0 · Live coverage inventory first (read-only, before any code).** Run `select postcode_pattern, category_id, provider_id from provider_service_areas` and the eligible-provider predicate below against the **remote** project (supabase MCP or REST with the admin service role) and paste the result in the PR. If live coverage is a handful of patterns, a hard gate would block most of London on day one — so the blocking behaviour ships behind `NEXT_PUBLIC_COVERAGE_GATE` (default **off**: the RPC runs, the result is logged and shown as a soft "We may not have a professional nearby yet" note; **on**: the gate/address/booking paths below block). The owner flips it after reading the inventory. The RPC, tests and wiring land regardless.
**D1 · New migration** `supabase/migrations/<timestamp>_is_postcode_covered.sql`. There is **no `providers` table** — eligibility lives on `profiles` + `provider_services`. Copy the predicate **verbatim** from the newest `get_assignment_candidates` (`supabase/migrations/20260904071917_assignment_match_signals.sql:21-147` — newest definition wins; older copies exist) so the two can never disagree. Coverage is **category-scoped** there, so the function takes an optional category:
```sql
create or replace function public.is_postcode_covered(p_postcode text, p_category_id uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.provider_service_areas psa
    join public.profiles p on p.id = psa.provider_id
      and p.role = 'provider' and p.kyc_status = 'approved'
      and p.registration_completed and not p.is_blocked
    join public.provider_services ps on ps.provider_id = p.id and ps.is_active
      and (p_category_id is null or ps.category_id = p_category_id)
    where (psa.category_id is null or p_category_id is null or psa.category_id = p_category_id)
      and upper(replace(p_postcode, ' ', '')) like upper(replace(psa.postcode_pattern, ' ', '')) || '%'
      and (p_category_id is null or public.provider_is_training_eligible(p.id, p_category_id))
  );
$$;
revoke all on function public.is_postcode_covered(text, uuid) from public, anon, authenticated;
grant execute on function public.is_postcode_covered(text, uuid) to anon, authenticated;
```
Re-read the source function before finalising — if its predicate differs from the above, the source wins. Mirror the grant in the re-grant block of `supabase/seed.sql:134-149` (the seed re-grants after migrations; an unmirrored revoke/grant silently diverges locally).
**D1b · DB test** `packages/db/src/postcode-coverage.db.test.ts` (copy the harness of `admin-permission-parity.db.test.ts`). Seed reality (`seed.sql:578-593`): the approved provider `a0…01` covers only **`N1`** (cleaning); the pending-KYC provider `a0…02` covers `SW9`. So: `is_postcode_covered('N1 0PQ')` **true**, `is_postcode_covered('SW9 1AA')` **false** (pending provider must not count), `is_postcode_covered('ZZ99 9ZZ')` false; with the cleaning category id, `N1` true; parity — for a seeded booking in `N1` vs `SW9`, `get_assignment_candidates` returns ≥1 / 0 rows.
**D1c · Wire it.** `/api/postcode/[code]` is a bare `lookupPostcode` wrapper with no Supabase client — add an anon client call to the RPC and return `covered: boolean` (no `unstable_cache`; it is one indexed query and the app uses that API nowhere). `PostcodeGate`: typo → inline error (already); valid but `!covered` and gate on → `/coming-soon?postcode=…` (`postcode-gate.tsx:51` already routes there); covered → continue. `AddressForm.save` (`address-form.tsx`): `!covered` and gate on → `role="alert"` "We don't cover {postcode} yet — email support@… and we'll tell you when we do." and do **not** save. Server side: `computeNetServicePrice` already selects `address.postcode` (`packages/domain/src/bookings/services/booking-service.ts:163-169`) — throw `postcode_not_covered` right after the existing `address_not_found` when the gate is on, and add the code to `KNOWN_CODES` in `apps/customer/app/api/bookings/route.ts:17` (that map is the real user-facing-error mechanism), so a stale saved address cannot slip through.
**D3 · Confirmation "what next"** (`book/success/page.tsx`): (a) "Add to calendar" — client component building a `data:text/calendar` `.ics` (`DTSTART`/`DTEND` from the slot window, Europe/London, `SUMMARY` = service name, `LOCATION` = address, `DESCRIPTION` = booking ref + `CANCELLATION_POLICY`) as an `<a download>`; (b) "Message your professional" → `/messages` only once `status` is `assigned` or later, otherwise the line "We'll notify you the moment a professional is matched" (no invented ETA — Honest-V1); (c) restate `CANCELLATION_POLICY` in one muted line.
**J1** is D1c's three states (typo / not covered / covered) — make each reachable in `quality.spec.ts` via `/coming-soon?postcode=ZZ991AA` (already) and a new public `/api/postcode/ZZ999ZZ` JSON assertion.

**Acceptance (PR4):** DB test green in the `tests (with database)` job (the no-skips gate proves it ran); live coverage inventory pasted in the PR; with the gate **on** in the CI quality spec (`NEXT_PUBLIC_COVERAGE_GATE=on` for that job only): `ZZ99 9ZZ` at the hero gate → `/coming-soon`, and the guest booking walk passes with the **seeded-covered** postcode `N1 0PQ` (not `SW1A 1AA` — the local seed does not cover it); on the Vercel preview (gate off by default) the existing guest E2E with `SW1A 1AA` still passes; success page shows the calendar link and the policy line; no `select('*')` introduced.

---

## PR5 — Hierarchy, IA, content (B, G, F)

**B1 · Home restructure (desktop, `app/(dashboard)/page.tsx`).** Remove `<PromoCarousel />` and `<HowItWorks />` from the page. `WhyUs` gains a compact 3-step strip (title / one-line detail, the existing `StepArt` thumbnails at 64px, no `01/02/03` numerals — the sequence is the strip's order) rendered above its four cards; `STEPS` in `how-it-works.tsx:6` is private — export it. The strip is a sibling block above the grid inside `max-w-page`, so `lg:grid-cols-4` is untouched. Keep `how-it-works.tsx` itself — `[service]/page.tsx:11` still renders it. `promo-carousel.tsx` has only `page.tsx` as an importer — delete it. Target ≤ 5,500px at 1440 (measured 6,839 on `main`).
**B1m · Mobile (`mobile-home.tsx`).** Same fold: `HowItWorks()` (`:450`) content becomes the strip at the top of the `WhyUsCarousel` section; remove the standalone section. The two rails at `:767-768`: render "Popular right now" only when it has ≥ 3 items, else merge into one rail titled "Popular services". Target ≤ 5,000px at 390 (5,745 on `main`).
**G1 · Header label.** `site-header.tsx:20-28`: `{ href: '/browse', label: 'All services' }`. Update the comment. `/browse` h1 already reads "All services".
**G2 · Delete `/chat`** (`app/(dashboard)/chat/page.tsx` — a bare `redirect('/messages')` — + `loading.tsx`). Its only references are `middleware.ts:34` and `robots.ts:19`; remove both. Confirm zero `href="/chat"` (grep). `routes.d.ts` regenerates per build; `typedRoutes` is off and nothing imports `Route`, so deletion is type-safe.
**G3 / F1 · Delete `/saved`** (orphan: zero inbound links; promos already live in `/account` → Promos). Its only references are `middleware.ts:39`, `robots.ts:29`, `global-mobile-cta.test.ts:25`; remove all three. This removes the only `capsLiteral` hit (`% OFF`); ratchet to 0.
**F2 · Copy sweep.** With `capsLiteral` at 0, a manual pass over every `<button>`/`<Link>`/`<h1-h3>` text node in `apps/customer` for sentence case (Codex lists any it changes in the PR body). Known acronyms stay.

**Acceptance (PR5):** `quality.spec.ts` adds a page-height assertion per route (`/` ≤ 5,500 desktop, ≤ 5,000 mobile); header shows Home · Services · All services · Bookings · Chat · Account; `curl -sI /chat` and `/saved` → 404; design-lint `capsLiteral` = 0; screenshots of `/` at 390 and 1440 attached.

---

## PR6 — Trust + live data (E)

**E1 · One-off cleanup script** `scripts/cleanup-test-data.mjs` (same env/REST pattern as `seed-service-skus.mjs`, service role from `apps/admin/.env`, `--check` dry-run first, `--apply` to write). Scope is explicit, never pattern-wide. The real cancel path (`cancelBooking`, `packages/domain/src/bookings/services/booking-service.ts:539-624`) deletes `booking_offers`, appends `booking_status_history`, refunds `wallet_applied_pence` to `wallet_ledger`, refunds card via Stripe and notifies the provider — and it is **not scriptable in production** (`test_otp` exists only locally), so the script must reproduce only the safe subset and refuse anything else:
- Bookings by `short_code` in `['53998553','15af8b95']` **and** `customer_id` = the `447700900003` test customer. `--check` must **assert** `status = 'pending_match'`, `payment_method = 'cash'`, `provider_id is null`, `wallet_applied_pence = 0`, and no `payments` row — otherwise abort with the reason. `--apply` then does exactly three REST writes per booking: `bookings` update (`status='cancelled'`, `cancelled_at=now()`, `cancellation_reason='test data'`), `booking_offers` delete by `booking_id`, `booking_status_history` insert (`from`/`to`/`reason`) — nothing touches wallet, Stripe or notifications because the assertions proved there is nothing to touch.
- Reviews: the column is **`author_id`**, not `customer_id` (`seed.sql:803`). Seed customer ids are `a0000000-0000-4000-8000-000000000003` … `…000a` (8). The script must first confirm those ids **exist in the live DB** and stop (never fall back to name matching) if none do; then `--check` lists the review ids/authors, `--apply` deletes them.
- Print everything `--check` would touch; log ids on `--apply`. Homepage caches 300s.
**E2 · Review count.** `provider-profile-client.tsx:167,169` use `ratingCount` (the `rating_count` column) for the heading; `reviews.length` only for the "showing N of" line if kept.
**E3 · Referral terms** as a short section in `app/terms/page.tsx` (the four bullets already on `/referrals`), and link to it from `/referrals`.
**E4 · `/accessibility` page truth.** After PR1 the sentence "Automated checks with axe on every route" is true — keep it, and add "in CI on every pull request". Bump "Last updated".

**Acceptance (PR6):** `--check` output pasted in the PR before `--apply`; after apply `select count(*) from reviews where author_id in (<seed ids>)` = 0 and both bookings `cancelled` with a `booking_status_history` row each; home reviews rail shows only non-seed authors (or the fallback set — never mixed); provider page heading count equals `rating_count`.

---

## PR7 — Performance + final ratchet (K, close-out)

**K0 · Measure before touching anything.** From PR1's CI build log, paste the `next build` route table (first-load JS per route and the shared chunks) and PR1's Lighthouse medians. The August baseline is mobile `/` **0.54**, ~1.2 MB client JS on `/layout` — the number to move is the shared chunk, not one card.
**K2 · framer-motion.** `components/ui/gradient-card.tsx:5` is the only app importer (`lib/booking-detail.test.tsx:26` `vi.mock('framer-motion')` must still resolve under pnpm after removal — keep it mocking a stub if needed). BUT `packages/ui/src/index.ts:8` barrel-exports `live-status-track.tsx` (framer-motion), the package has **no `"sideEffects": false`**, and it is `transpilePackages`-bundled — so framer-motion is most likely already in the shared chunk on every route and removing one import saves nothing. Do, in order: (1) `"sideEffects": false` in `packages/ui/package.json`; (2) `LiveStatusTrack` becomes a `next/dynamic` import with `ssr: false` at its one call site (`booking-detail.tsx:549,553`); (3) gradient-card → CSS (`transition-transform duration-base ease-out-soft`, the global reduced-motion clamp applies); (4) drop `framer-motion` from `apps/customer/package.json`. Same treatment for **`cobe`** (the WebGL globe in `become-provider-section.tsx`, home only): `next/dynamic` `ssr: false` + render only when the section enters the viewport (`IntersectionObserver`, the pattern `promo-carousel.tsx` used). Re-measure the route table after each step; state the delta per step in the PR body — no target is asserted in advance.
**K3 · Lighthouse thresholds to final, from data.** Desktop: `categories:performance` ≥ 0.9 and `best-practices` ≥ 0.9 → `error` on all five URLs. Mobile: set `performance` to the **measured post-K2 median minus 0.03** as `error` (so regressions fail) and keep ≥ 0.9 as `warn`. `quality-allowlist.json` must be empty; remaining `moderate` axe violations fixed and the axe gate widened to all impacts.
**K-honesty.** Area K scores 5 only if mobile performance clears 0.9 on `/`. If the post-K2 measurement lands below that, PR7 reports the gap with the top three remaining chunks by size and stops — the next step is a product decision (image weight on the home page, the marquee, section count), not a threshold edit. Claude scores K from the number, not the intent.
**Close-out:** append a **Re-score** section to `docs/UX-AUDIT-2026-09-05-customer.md` (and the HTML) with the new A–L table, each row citing its gate (rule/test/job) — Claude writes this during review, Codex leaves the placeholder heading.

**Acceptance (PR7):** `a11y-perf` job green with all assertions at their final levels; per-step bundle delta and the final Lighthouse medians stated for all 10 (url × preset) pairs; no allowlist entries; if mobile `/` < 0.9, the gap report is in the PR body.

---

## Verification — Claude's review protocol (per PR and at the end)

Per PR: read the diff; run `node scripts/design-lint.mjs`, `pnpm exec vitest run apps/customer packages/ui packages/utils packages/db` (DB suites in CI only), and inspect the `a11y-perf` job artifacts; open the Vercel preview with the protection-bypass header (`vercel api /v9/projects/<id>` → `protectionBypass` key → `x-vercel-protection-bypass` + `x-vercel-set-bypass-cookie`) as iPhone 13 and 1440 and re-run the audit probes (headings, landmarks, sub-44 targets, fixed/sticky geometry, page height, price strings, `href="#"`, sub-11px text). PR4 and PR6 additionally get the guest E2E (`.playwright-mcp/guest-e2e.mjs`, fresh slot) and the not-covered variant.

At the end: re-score A–L with one line of evidence per area, write the Re-score section, and update memory. A 5 requires: the gate exists, it is at its final threshold, and it is green on `main`.

## Out of scope (say no if Codex proposes them)

Redesigning the visual language; merging `/browse` into `/services`; adding a wallet ledger or automated assignment; provider/admin apps; editing applied migrations; new promo codes; any "Most booked"/volume claim not backed by data.
