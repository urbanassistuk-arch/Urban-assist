<!--
Codex execution brief. Hand PRs ONE AT A TIME, in order:

  "Read docs/PLAN-launch-checklist-2026-09-10.md. Execute PR<n> exactly as written:
  respect 'Decisions already taken' and 'Repo gotchas', branch from main, make CI
  green (or run the local gate recipe if Actions minutes are out), open the PR with
  the acceptance evidence in the body, and stop. Do not start PR<n+1>."

Claude reviews each PR before the next starts.
STATUS: ALL SIX PRs ARE MERGED and verified 2026-09-11 — main @ 23392ea. This brief is closed.
  PR1 b1bf36a | PR2 18729e4 | PR3 d35ce64 | PR4 8d90924 (#140) | PR6 573337b (#141)
  PR5 23392ea — committed directly to main, no PR; branch codex/pr5-tablet-links-weight
  is unmerged and carries an abandoned second PR6 (8176b59) — delete it.
Verification: no FAIL verdicts. Green — typecheck, lint, design:lint, security:lint,
3 sequential builds, vitest 666 pass (1 skip needs CI's fake SENTRY_DSN, passes with it),
e2e:quality 60 pass / 6 env-skips on mobile+desktop+tablet, provider e2e 25 pass, attack 7/7.
NOT RUN: Lighthouse — lhci dies on Windows with chrome-launcher EPERM before any
assertion, twice, incl. with an isolated TMPDIR. Its thresholds are unverified locally;
run it in CI.
OPEN (owner): four merged migrations are still unapplied live — bookings INSERT/UPDATE/
DELETE remains granted to `authenticated` and provider_documents has no size/MIME limit
in production. og:image is absent on 19 self-overriding routes (pre-existing, not PR1).
security-lint check 5 sees only `create table public.X`, 26 of ~51 tables.
Owner rule: no Claude-Session / session links in commits or PRs.

LAUNCH GATE (2026-09-11, owner decision — do not re-raise as a bug):
The hosted project still accepts the fixed SMS test OTP 123456 for four numbers
(447123456789, 919876543210, 447700900001, 447700900003). This is KEPT ON PURPOSE
because Twilio is not paid yet, so there is no other way to sign in for testing.
Acceptable only while production holds test data alone (today: 8 profiles,
35 bookings, no real users). Before opening signup to the public, in this order:
  1. enable/pay Twilio so real SMS OTP works on hosted
  2. verify a real send end to end
  3. delete the four test numbers in the dashboard (Authentication ->
     Sign In / Providers -> Phone) plus refresh-token rotation, OTP
     length/expiry/max-frequency, leaked-password protection
  4. only then allow public signup
Not doable from the CLI here: four logins all authenticated an account seeing zero
organisations and only the unrelated FamilyDoc project; the hosted Supabase MCP has
DB access but no auth-config tool. Dashboard-only, as the right account.
-->

# Plan: 58-item launch checklist — Codex execution brief

## Context

Owner pasted a 58-item launch checklist (legal, SEO, marketing, security). Three read-only
explorers audited `main` @ `c07ac33` with `file:line` evidence. Result:

- The list has **17 duplicates** (privacy ×2, favicon ×2, form validation ×2, meta ×3,
  alt text ×2, OG ×2, analytics ×2, storage ×2, IDOR/isolation/record-access ×3, CTA ×2).
  Deduped: **41 unique items**.
- **28 are already shipped** — most security items landed as PRs #134–#139 (plan
  `~/.claude/plans/replicated-zooming-dragonfly.md`), legal pages are real UK-GDPR copy,
  Lighthouse/axe gates run in CI, attack harness exists (`pnpm attack`).
- **10 real code gaps** remain, none large. Biggest: provider + admin apps are fully
  crawlable (no robots, no noindex), admin has no 404/error page, no product analytics,
  no crisis-language handling on a live free-text chat, Twilio MFA recovery code sits in
  plaintext in `.gitleaks-baseline.json`.
- **6 items are owner-only** (dashboard toggles, env parity, branch protection, solicitor
  review, unapplied migrations, credential rotation).
- **2 are N/A** (AI disclosure — no AI at runtime; cookie banner — only strictly-necessary
  cookies, and the chosen analytics is cookieless).

Outcome: 5 small PRs + 1 optional, an owner list, and a status matrix that doubles as the
go-live doc (none existed — `docs/domain-cutover-runbook.md` was the closest).

## Decisions already taken by the owner (do not re-open)

1. **Analytics = Vercel Analytics** (cookieless). No GA4, no cookie banner.
2. **Crisis response = keyword trigger** in chat + support form, inline resources card, admin
   flag via `support_tickets`. Never block or delay the message.
3. **Codex executes, Claude reviews**, one PR at a time.
4. **Owner-only items listed once**, no nagging.
5. Standing rules from memory: UC mobile stays UA-sniffed; no fake bundles/DBS/metrics; TS
   taxonomy is the SKU source; never white-on-accent; no session links in commits.

## Principles for Codex

- **Ponytail.** Smallest diff. Native/platform feature before code (`robots.ts` over
  middleware, `opengraph-image.tsx` over a design tool, bucket MIME over a route). Delete
  dead plumbing rather than leave it.
- **Gate before fix.** Every PR leaves one runnable check that fails if the fix regresses.
- **Never edit an applied migration.** Nothing in this plan needs a migration.
- Mark deliberate ceilings with `// ponytail: <ceiling>, <upgrade path>`.

## Repo gotchas Codex must respect (each burned a prior session)

- No Python `read_text/write_text` patches — double-encodes, `next build` fails, typecheck passes.
- Never `select('*')` — column-granted tables 42501; `scripts/security-lint.mjs` ratchets it.
- Local `next build` OOMs / dies at 0xC0000409 under contention. Build apps **sequentially**;
  CI or `NODE_OPTIONS=--max-old-space-size=6144`.
- Client components must import from `@urban-assist/db/browser`, never the root barrel
  (`server-only` guard kills the Vercel build — that is the guard working).
- Codemods that touch `'use client'` files have dropped the directive before → HTTP 500.
  Sweep after any mechanical edit.
- Tailwind v4: `grid-cols-[2fr,3fr]` is silently one column; use underscores.
- Middleware matcher excludes `/api` in all 3 apps; every handler self-checks auth.
  `security-lint.mjs` `GUARD_ALLOWLIST` (19 routes) documents the deliberate no-auth ones.
- GH Actions minutes exhausted until next month. Local gate: `pnpm -r typecheck && pnpm -r lint
  && pnpm design:lint && pnpm security:lint`, then `npx -y supabase@latest start`, export
  `supabase status -o env`, `pnpm vitest run` (0 skipped), `pnpm e2e:quality`, `pnpm attack`.
  Workspace `supabase` 2.109.1 fails at migration 0005 — use `npx -y supabase@latest`.
- Dev server: never `pnpm dev | grep`; redirect to a file. Homepage data cached 300s.

## Status matrix (deduped; original numbers in brackets)

| Item | State | Evidence | Fix in |
| --- | --- | --- | --- |
| Privacy policy [1,49] | DONE (legal review pending) | `apps/customer/app/privacy/page.tsx` 8.4KB real UK-GDPR copy, named controller; source comment L22 "requires legal review" | Owner |
| Terms [2] | DONE (legal review pending) | `apps/customer/app/terms/page.tsx`, imports live `CANCELLATION_POLICY`; +11 more legal pages | Owner |
| Secrets off frontend / hide keys [3,19] | DONE, 1 residue | 26 `NEXT_PUBLIC_*` all public-shaped; source maps stripped `ci.yml:155`. `packages/integrations/src/stripe/client.ts:12` instantiates Stripe with no `server-only` | PR4 |
| Force HTTPS [4] | DONE | HSTS `max-age=63072000; includeSubDomains; preload` in `tooling/security-headers.js`; Vercel redirects http→https platform-side | — |
| Cookie consent banner [5] | N/A → guard | Only strictly-necessary cookies (`cookie-reference/page.tsx:34`); Vercel Analytics sets none. PECR exemption applies | PR2 (cookie-allowlist test) |
| Meta titles + descriptions [6,44,47] | 33/40 | `layout.tsx:26-49` template + default; 7 untitled routes are all auth-gated/noindex except `(dashboard)/providers/[id]` | PR1 |
| Social preview / OG [7,53] | PARTIAL | Root OG = `/login-bg.png` (1200×630 but a login backdrop); no `opengraph-image.tsx` | PR1 |
| Favicon + tab title [8,41] | PARTIAL | `app/icon.png` ×3 apps, manifest ok; no `favicon.ico`, no `apple-icon` | PR1 |
| Sitemap + robots [9] | customer DONE, provider/admin MISSING | `apps/customer/app/{sitemap,robots}.ts` (dynamic catalog walk). Provider + admin: no robots, no noindex → fully crawlable | PR1 |
| Alt text [10,54] | DONE | Every `<Image>/<img>` has alt (decorative = `alt=""`); CI axe + LH a11y=1 (`lighthouserc.json`, `e2e/support/quality-checks.ts:173`) | — |
| Compress images [11] | DONE, 2 residues | 272 webp, 3 png; `login-bg.png` 248KB, `media/loops/cleaning-loop.mp4` 2.99MB; avif off **deliberately** (per-transform billing comment in `next.config.js:31`) | PR5 |
| Page load speed [12] | DONE | LHCI desktop perf ≥0.90 error, mobile ≥0.55 error (medians 0.62–0.71 recorded in config `_note`); `ci.yml:260,401` | — |
| Custom 404 [13] | customer DONE | Provider: no `not-found.tsx`. Admin: no `not-found.tsx` **and** no `error.tsx` | PR1 |
| Broken links [14] | MISSING | No linkinator/lychee/link step anywhere | PR5 |
| Form validation [15,48] | DONE, 2 nits | All 8 forms server-validated (zod or DB constraint). `rating-prompt.tsx` comment has no client `maxLength` (server caps 2000); support + chef forms don't pass `error` to `Field` so `aria-invalid` never fires | PR3 |
| Spam protection [16] | PARTIAL (defensible) | No captcha. No unauthenticated write form exists; OTP-send + postcode endpoints rate-limited. Turnstile deferred to domain cutover (`docs/domain-cutover-runbook.md`) | PR4 (more limits) |
| Analytics [17,57] | MISSING | Only `@vercel/speed-insights` (all 3 layouts) + Sentry. Zero product analytics | PR2 |
| Clear CTA / above fold [18,51] | DONE | `components/hero.tsx:52` postcode gate + "Check"; mobile `mobile-home.tsx:103` | — |
| Enable RLS [20] | DONE | 51/51 tables; 4 deliberate deny-all pinned (`20260901091240`). No coverage guard | PR4 (static check) |
| IDOR / isolation / record access [21,24,37] | DONE | `packages/db/src/rls.db.test.ts` + 9 more `*.db.test.ts`; attack probes 2, 4 | — |
| Git secrets scan [22] | DONE, 1 residue | gitleaks v8.28.0 full-history (`secret-scan.yml`). `.gitleaks-baseline.json:303-304` holds Twilio MFA recovery code in plaintext | PR4 |
| Lock admin routes [23] | DONE | `apps/admin/middleware.ts` → `requireAdmin + requireAal2` (`packages/db/src/middleware.ts:113,126`); probe 1 | — |
| Rate limit APIs [25] | 19/75 | Uncovered with real cost: provider `register`, `location`, `kyc/verify`; customer `fcm-token`, `account/delete`, `account/export` | PR4 |
| Storage buckets / private bucket [26,45] | DONE (unapplied live) | `20260909040000_bucket_limits.sql`; `avatars` public by design with MIME+size cap; 3 private | Owner (apply) |
| Validate all inputs [27] | 42/75 zod | 8 body-reading routes without zod (csp-report ×3, voice/inbound, provider auth/start, jobs/[id]/complete, online, stripe/payout); all 8 admin server-action files zero zod | PR4, PR6 |
| Block unauth routes [28] | DONE | 3 middlewares; 19 no-auth routes = exactly `GUARD_ALLOWLIST` | — |
| SQL injection [29] | DONE | No raw SQL; 29 typed RPCs; `format()` only in catalog DDL | — |
| Sensitive logs [30] | DONE | `packages/utils/src/sentry-scrub.ts`, 9 configs, pipeline test; 0 `console.log` in api/lib | — |
| Field tampering [31] | DONE (unapplied live) | `20260909030000_bookings_insert_lock.sql`; bookings API takes SKU ids only; probe 3 | Owner (apply) |
| Restrict uploads [32] | DONE | Bucket MIME allowlist + size caps; probe 7. Magic-byte sniffing skipped (bucket check is server-side) | — |
| Secure server logic [33] | DONE | Money/promo/payout from DB; Stripe sig verified | — |
| Trim API responses [34] | ratchet | `security:lint` live: customer 10/12, provider 11/13, admin 6/7 | PR4 (ratchet) |
| Secure auth sessions [35] | DONE, doc drift | `sameSite: lax`, `secure` when `NEXT_PUBLIC_APP_URL` is https, `httpOnly` **deliberately off** (`packages/db/src/server.ts:34`) but `docs/Security.md` §1.1 claims HTTP-only | PR4 (doc) |
| Scan dependencies [36] | DONE | `pnpm audit --prod --audit-level=high` blocking; Dependabot npm+actions | — |
| Attack our own app [38] | DONE | `e2e/tests/security.e2e.spec.ts` 7 probes, `pnpm attack`, `ci.yml:279` | — |
| Response time promise [39] | DONE | `packages/utils/src/constants.ts:59-61` `SUPPORT_SLA`, rendered `help-client.tsx:204` | — |
| Sticky mobile CTA [40] | DONE, dead plumbing | Per-page `StickyBookBar`/`StickyActionBar` live; `lib/global-mobile-cta.ts:31` hard-wired `return false`, component still mounted in `providers.tsx:16` | PR5 (delete) |
| Responsive design [42] | 390 + 1440 only | `e2e/playwright.quality.config.ts:35-45`; no tablet | PR5 |
| Real reviews [43] | DONE | `lib/homepage-data.ts:133` `MIN_REAL_REVIEWS=3`, honest fallback copy + JSON-LD gated | — |
| 5 FAQs [46] | DONE | `help/faqs.ts` 5 + chef 5 + per-subcategory; `FAQPage` JSON-LD ×3 | — |
| Thank-you page [50] | DONE | `(dashboard)/book/success/page.tsx`, DB-verified state | — |
| Data disclosure [52] | DONE | Privacy names processors | PR2 (add Vercel line) |
| AI usage disclosure [55] | N/A | No `anthropic/openai/@ai-sdk` anywhere; nothing to disclose. Add a privacy line the day an LLM ships | — |
| Loading screens [56] | DONE | 36 `loading.tsx` + `packages/ui/src/skeletons.tsx` | — |
| Self-harm response [58] | MISSING | Zero hits for crisis/samaritans/116 123; live chat at `(dashboard)/messages` | PR3 |

---

## PR1 — Crawl control, error pages, metadata, share image (items 6, 7, 8, 9, 13)

### Files

- `apps/provider/app/robots.ts`, `apps/admin/app/robots.ts` — new, 4 lines each:
  `rules: { userAgent: '*', disallow: '/' }`.
- `apps/provider/app/layout.tsx:24`, `apps/admin/app/layout.tsx:24` — add
  `robots: { index: false, follow: false }` to `metadata`.
- `apps/provider/app/not-found.tsx`, `apps/admin/app/not-found.tsx`, `apps/admin/app/error.tsx` —
  copy the customer pattern (`apps/customer/app/not-found.tsx`, `error.tsx`); reuse `EmptyState` /
  `ErrorState` from `@urban-assist/ui`. Admin error page must not render error details
  (`error.digest` only).
- `apps/customer/app/(dashboard)/providers/[id]/page.tsx` — add `generateMetadata` reading the
  same `profiles` columns already fetched: title `${full_name}` (template appends brand),
  description "Verified home-services professional on Urban Assist", `robots: { index: false }`
  (route already in `robots.ts` disallow — keep consistent). Do not add a second DB round-trip:
  extract the profile fetch into a local `getProvider(id)` wrapped in `React.cache`.
- `apps/customer/app/opengraph-image.tsx` — new, `ImageResponse` 1200×630: ink background,
  "Urban Assist" wordmark, tagline "Home services, sorted." (matches `hero.tsx` h1), ember
  accent bar. Use `--ink`/`--accent` hex values from `packages/ui/src/globals.css` literally
  (ImageResponse has no CSS vars). Remove `images: ['/login-bg.png']` from `layout.tsx:36`
  (file-based OG takes over; Next reuses it for twitter when no `twitter-image` exists).
- `apps/customer/app/favicon.ico` + `apps/customer/app/apple-icon.png` (180×180) — generated
  from `public/icon-512.png` with the existing Pillow setup (`scripts/convert-to-webp.py` shows
  the invocation style); commit the binaries, no new script. Provider/admin: `apple-icon.png`
  only (no public traffic).

### Must NOT change

Customer `robots.ts` / `sitemap.ts`; the 6 auth-gated untitled routes (they are noindex by
robots and add nothing).

### Tests

- Extend `e2e/support/quality-checks.ts` route sweep with one step: `document.title` non-empty
  and ≠ the bare default on every crawled route.
- Attack-harness style probe is overkill; acceptance uses curl.

### Acceptance (PR1)

```
curl -s $PROVIDER/robots.txt     → "Disallow: /"
curl -s $ADMIN/robots.txt        → "Disallow: /"
curl -s $PROVIDER/ | grep -o 'name="robots"[^>]*'   → noindex
curl -sI $CUSTOMER/opengraph-image → 200 image/png; body decodes to 1200x630
curl -sI $CUSTOMER/favicon.ico $CUSTOMER/apple-icon.png → 200
curl -s -o /dev/null -w '%{http_code}' $ADMIN/nope → 404 with branded page (not Next default)
```

Paste the six lines in the PR body. `pnpm e2e:quality` green.

---

## PR2 — Vercel Analytics + cookie guard (items 5, 17, 52, 57)

### Files

- `apps/customer/package.json` — add `@vercel/analytics` (same major line as speed-insights).
  Customer only; provider/admin have no funnel to measure.
- `apps/customer/app/layout.tsx:74` — `<Analytics />` next to `<SpeedInsights />`.
- `tooling/security-headers.js` — no change needed: `va.vercel-scripts.com` +
  `vitals.vercel-insights.com` already in `script-src` and `connect-src`. Verify with the
  Report-Only collector: zero new `/api/csp-report` hits after a page load.
- `apps/customer/app/cookie-reference/page.tsx` — one row under "Strictly necessary" siblings:
  "Analytics — Vercel Web Analytics — cookieless, no persistent identifier, no cross-site tracking."
- `apps/customer/app/privacy/page.tsx` — one processor line: Vercel Inc. (hosting + cookieless
  analytics), US, SCCs/DPF. Do not touch the "requires legal review" comment.

### Skipped

Cookie consent banner — `// ponytail:` only strictly-necessary cookies exist and the analytics
is cookieless; add a banner the day a cookie-setting tag (GA/Meta pixel) ships. The guard
below makes that day loud.

### Tests

- `e2e/support/quality-checks.ts` — new step in `checkRoute`: `context.cookies()` names must
  match `/^(sb-|__stripe_)/`. Fails on any new cookie → forces the banner conversation.

### Acceptance (PR2)

Network tab on `/` shows `/_vercel/insights/script.js` 200; `document.cookie` unchanged before/
after; quality sweep green with the cookie step; `pnpm security:lint` unchanged. Owner must
enable Web Analytics in the Vercel project (package no-ops until then) — Owner list.

---

## PR3 — Crisis-language response + form nits (items 58, 15)

### Files

- `packages/utils/src/crisis.ts` — new, ~20 lines:
  `export function detectCrisis(text: string): boolean` — lower-case, word-boundary regex over
  a fixed list (`suicid`, `kill myself`, `end my life`, `self-harm`, `self harm`, `want to die`,
  `hurt myself`, `overdose`, `don't want to be here`, `no reason to live`). Export the list
  for the test. `// ponytail: keyword list, swap for a moderation API if false positives bite`.
- `packages/utils/src/crisis.test.ts` — 6 asserts: 3 hits, 3 misses ("kill the mould",
  "overdose of cleaning fluid" is a **hit** — safer to over-show).
- `apps/customer/components/crisis-card.tsx` — server-safe presentational card:
  "If you're in immediate danger call **999**. Samaritans **116 123** (free, 24/7).
  NHS **111**." Uses `Card` from `@urban-assist/ui`; `role="status"`, `aria-live="polite"`.
  Mirror into `apps/provider/components/crisis-card.tsx` (copy; two apps, no shared UI change).
- `apps/customer/app/api/messages/route.ts`, `apps/provider/app/api/messages/route.ts`,
  `apps/customer/app/api/support/route.ts` — after the successful write:

  ```ts
  const crisis = detectCrisis(parsed.data.content);
  if (crisis) {
    await createServiceRole().from('support_tickets').insert({
      raised_by: user.id, booking_id, category: 'safeguarding',
      description: `Auto-flag: crisis language in ${source} ${id}`,
    });
  }
  return NextResponse.json({ ...message, crisis });
  ```

  Insert failure must not fail the request (log via existing `console.error` path). The
  message is **always** delivered; detection only adds.
- `apps/customer/app/(dashboard)/messages/messages-client.tsx:164` and
  `apps/customer/app/(dashboard)/help/support-form.tsx` — if response `crisis === true`, render
  `<CrisisCard />` above the composer / under the success state, until page unload.
  Provider `messages-client` equivalent.
- `apps/customer/app/(dashboard)/help/help-client.tsx` — static "Need urgent help?" section
  rendering the same card (always visible, bottom of page).
- Form nits, same PR (already in these files): `rating-prompt.tsx` comment `maxLength={2000}`;
  `support-form.tsx` and `chef-on-demand/book/book-form.tsx` pass their existing error strings
  into `Field error={…}` so `aria-invalid` fires (primitive already wires it — `primitives.tsx:211`).

### Must NOT change

`sendBookingMessage` domain function; realtime path; message content (no filtering/redaction).
Admin inbox reads `support_tickets` already — `safeguarding` shows up as a normal ticket
category, no admin UI change.

### Tests

- `crisis.test.ts` (above).
- Existing `apps/customer/app/api/support/route.test.ts` if present, else messages route test:
  one case — crisis body → 200, `crisis: true`, service-role insert called with
  `category: 'safeguarding'`.

### Acceptance (PR3)

`pnpm vitest run packages/utils` green; manual: send "I want to end my life" in a booking chat
on the local stack → message appears, card appears, `select category from support_tickets
order by created_at desc limit 1` = `safeguarding`. Screenshot in PR body.

---

## PR4 — Security residue (items 3/19, 20, 22, 25, 27, 34, 35)

### Files

- `packages/integrations/src/stripe/client.ts` — `import 'server-only'` at top. Then grep every
  importer; any `'use client'` importer is a real bug to fix, not a reason to remove the guard.
  Same for the other 3 files reading `STRIPE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` (Codex:
  `grep -rln "STRIPE_SECRET_KEY\|SUPABASE_SERVICE_ROLE_KEY" apps packages --include=*.ts
  --exclude=*.test.ts`).
- `scripts/security-lint.mjs` — new check 4: any non-test file under `apps/`/`packages/`
  reading `process.env.(STRIPE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|EDGE_FUNCTION_SECRET|
  CRON_SECRET)` must contain `import 'server-only'` or live under `supabase/functions`,
  `scripts/`, `*.config.*`, `instrumentation.ts`. New check 5 (RLS coverage, static): every
  `create table [if not exists] public.<t>` across `supabase/migrations/*.sql` +
  `supabase/bootstrap.sql` has a matching `alter table [only] public.<t> enable row level
  security` somewhere, unless the table is later dropped. `// ponytail: static grep over
  migrations; a pg_class assertion needs a definer RPC — add if a table ever gets created
  outside migrations`.
- `scripts/security-lint.mjs:33-35` — ratchet `SELECT_STAR_THRESHOLDS` to `10/11/6` (current
  live counts).
- `.gitleaks-baseline.json:303-304` — replace `Match`/`Secret` values with
  `"REDACTED (Twilio MFA recovery code; matching is by Fingerprint)"`, same idiom as the JWT
  entries. **Do not delete the entry** — CI scans full history and the blob at `660b4fe` is
  still reachable.
- `writeRateLimit('<name>')` keyed on `user.id` (pattern: `apps/customer/app/api/support/
  route.ts:21`) on: `apps/provider/app/api/register/route.ts` (key: `rateLimitKey(req.headers)`
  — pre-auth), `apps/provider/app/api/location/route.ts` (use `lookupRateLimit`, 60/15m —
  it's a heartbeat), `apps/provider/app/api/kyc/verify/route.ts`, `apps/customer/app/api/
  fcm-token/route.ts`, `apps/customer/app/api/account/delete/route.ts`, `apps/customer/app/api/
  account/export/route.ts`. Six routes, not fifty-six: `// ponytail: limits where abuse costs
  money or data; the rest are read-only or admin aal2`.
- zod on the 5 body-reading gaps that matter: `apps/provider/app/api/auth/start/route.ts`
  (mirror customer's schema), `provider/api/jobs/[id]/complete`, `provider/api/online`,
  `provider/api/stripe/payout`, `customer/api/voice/inbound` (Twilio form body — validate the
  fields actually read). `csp-report` ×3: size-cap the body (`req.text()` ≤ 8KB) and `JSON.parse`
  in try — schema-less by nature.
- `docs/Security.md` §1.1 — replace "HTTP-only cookies" with the truth: `sameSite=lax`,
  `secure` on https, **not** `httpOnly` because the browser client reads the session for
  realtime/uploads; XSS defence is CSP (report-only today) + no `dangerouslySetInnerHTML`
  outside JSON-LD.

### Must NOT change

`GUARD_ALLOWLIST`; bucket/bookings migrations (already authored; owner applies); `httpOnly`
(needs a server-only auth refactor — separate project).

### Tests

- `scripts/security-lint.mjs` self-check: temporarily add a `process.env.STRIPE_SECRET_KEY`
  read to a `'use client'` file → lint exits 1; revert. Paste both outputs.
- One 429 case added to `apps/provider/app/api/register/route.test.ts` (exists).

### Acceptance (PR4)

`pnpm security:lint` prints checks 1–5 all ok with the ratcheted counts; `pnpm attack` still
7/7; `git grep VACCG` → 0 hits; register route test green incl. 429.

---

## PR5 — Broken links, tablet viewport, weight, dead CTA plumbing (items 11, 14, 40, 42)

### Files

- `e2e/support/quality-checks.ts` — new exported `collectInternalLinks(page)` (all `a[href]`
  starting with `/`, minus `mailto:`/`tel:`/hash-only, deduped across the sweep in a module-level
  `Set`), and a final `test('no broken internal links')` in `e2e/tests/quality*.spec.ts` that
  `request.get()`s each unique path once and asserts `status < 400` (allow 401/307 for the 6
  `PROTECTED_PREFIXES` when unauthenticated). `// ponytail: same-origin only; external links are
  a monthly manual pass, add lychee if they ever matter`.
- `e2e/playwright.quality.config.ts:35-45` — third project `tablet`:
  `{ ...devices['iPad Mini'], browserName: 'chromium' }` (768×1024). Same for the provider
  quality config. Expect new overflow/tap-target failures at 768 — fix them in this PR (the
  Tailwind `md:` breakpoint is 768 so this is exactly the seam nobody tests); do not allowlist.
- `apps/customer/public/login-bg.png` → `login-bg.webp` via `pnpm images:convert`; update the
  login page reference. (OG no longer needs the PNG after PR1.)
- `apps/customer/public/media/loops/cleaning-loop.mp4` — confirm `VideoLoop` is poster-first
  and `preload="none"` (memory says poster-first). If `preload` is not `none`, set it. Re-encode
  only if it is loaded above the fold: `ffmpeg -i in.mp4 -crf 30 -an -movflags +faststart`,
  target ≤ 1MB. Record before/after bytes in the PR body.
- Delete `apps/customer/lib/global-mobile-cta.ts`, its test, `components/global-mobile-cta.tsx`
  (or wherever `GlobalMobileCta` lives), and the mount at `app/providers.tsx:16`. Keep
  `hasBottomTabs` if anything else imports it (grep first) — move it next to its only caller.
  Git has the old plumbing if a priced surface ever wants it.

### Must NOT change

`lighthouserc*.json` thresholds; `images.formats` (webp-only is a billing decision).

### Acceptance (PR5)

`pnpm e2e:quality` green on 3 projects; link test lists `n unique paths, 0 broken` in output
(paste); `du -b` before/after for the two assets; `grep -rn GlobalMobileCta apps` → 0.

---

## PR6 (optional, owner may skip) — Admin server-action validation (item 27)

`apps/admin/app/(app)/actions.ts`, `chef-requests/[id]/actions.ts`, `customers/[customerId]/
page.tsx`, `pricing/page.tsx`, `promotions/page.tsx`, `services/page.tsx`,
`services/[subcategoryId]/page.tsx`, `training/page.tsx` — parse every `FormData`/arg at the
top with a local `z.object`; ids via `z.string().uuid()`, money via `z.coerce.number().int()
.min(0).max(…)`. Extend `security-lint.mjs` check 2 to `'use server'` files so the count can
ratchet. Admin is aal2 + permission-gated, so this is defence in depth, not an exposure —
which is why it is last and optional.

---

## Owner actions (not PRs — listed once)

1. **Apply 4 migrations live**: `20260905181500_is_postcode_covered`,
   `20260909020000_provider_job_events`, `20260909030000_bookings_insert_lock`,
   `20260909040000_bucket_limits` (live DB stops at `20260904080112`). MCP `apply_migration`
   renames versions — align filenames after, or use `pnpm db:migrate`.
2. **Branch protection on `main`**: none today (`gh api …/branches/main/protection` → 404).
   Require `static`, `test`, `build`, `security-e2e`, `gitleaks` once Actions minutes renew.
3. **Vercel env parity** (`docs/domain-cutover-runbook.md` §"Do these first"): `SENTRY_*`,
   `UPSTASH_REDIS_REST_URL/TOKEN` (without them every limiter is per-instance memory and locks
   fail open), `CRON_SECRET`, `NEXT_PUBLIC_APP_URL` must be `https://…` or the `secure` cookie
   flag is off; prod still points at dead Supabase project `eykbspfsgorjckfsqctq`.
4. **Enable Web Analytics** in the Vercel customer project (PR2 no-ops until then).
5. **Supabase dashboard**: refresh-token rotation, SMS OTP length/expiry/max-frequency, delete
   any `[auth.sms.test_otp]` numbers that reached hosted.
6. **Solicitor review** of `/privacy` and `/terms` (both carry in-source "review before launch"
   comments); confirm company number `14892337` and the City Road address are the real entity.
7. **Credential rotation** (declined 2026-08-17, listed for completeness, not re-argued):
   Supabase service_role/anon, Twilio MFA recovery code (`660b4fe`), 21st.dev key. History purge
   only after rotation; then prune baseline fingerprints.
8. Domain cutover runbook still applies (Turnstile, CSP enforce, WAF) — separate project.

## Verification — Claude's review protocol (per PR and at the end)

Per PR: read the full diff; run `pnpm -r typecheck && pnpm -r lint && pnpm design:lint &&
pnpm security:lint`; `pnpm vitest run` with 0 skipped; `pnpm e2e:quality` (PR1, PR2, PR5);
`pnpm attack` (PR4); open the Vercel preview at iPhone 13 + 1440 (+ 768 after PR5) and re-run
the acceptance curls against the preview host. Reviewer subagents have invented line numbers
before — re-verify every cited line against the file.

At the end: re-grade the status matrix (target: every row DONE, N/A, or Owner); `graphify
update .`; update memory with shipped SHAs.

## Out of scope (say no if Codex proposes them)

GA4 / GTM / cookie banner; CSP enforce mode + nonce pipeline; `httpOnly` cookies; magic-byte
upload sniffing; avif; ML moderation; Turnstile/BotID (needs real hostnames); CodeQL; rate
limits on the remaining ~50 read-only/admin routes; `force row level security`; new logger
or schema packages; tablet allowlisting instead of fixes.
