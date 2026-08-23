# Measured deltas vs Phase 0 baseline

Running record. Each entry names the phase that produced it. Numbers are measured from
rebuilt artifacts (`app-build-manifest.json`, filesystem), never estimated.

## Phase 2 — static assets (+ bones import move)

| Item | Before | After |
| --- | --- | --- |
| `apps/customer/app/icon.png` | 433,685 B (1254×1254) | 82,709 B (512×512) |
| `public/icon-192.png` | 433,685 B (1254×1254) | 14,914 B (192×192) |
| `public/icon-512.png` | 433,685 B (1254×1254) | 82,709 B (512×512) |
| Login page art | `login-bg.png` 631,388 B | `login-bg.webp` 75,140 B |
| OG metadata image | `/login-bg.png` | `/login-bg.png` unchanged (1024² source cannot meet the 1200px OG guidance without upscaling; kept as scraper-only asset) |
| Logo asset (bundled every route via `Logo`) | raster-in-svg ~608 KB decoded | `urban-assist.webp` **6,000 B** (512²) |
| Video payload on `/services/electrical|plumbing` | 9,665,118 / 9,593,833 B mp4 | 0 B — slug removed from `LOOP_SLUGS`, designed card-art fallback renders; posters kept |
| `/layout` client JS | 1201 KB | **1196 KB** |
| boneyard bytes in `/layout` closure | — | 0 KB |

Census correction, verified twice (including a clean rebuild): moving
`import '../bones/registry'` out of the root layout shrank `/layout` by **5 KB**, not the
census's claimed "~432KB". The 432KB figure was the boneyard-js *package on disk*; webpack
only bundles `registerBones` + the 3.7KB skin JSON. The move stays in as correct scoping
(registration now lives beside its only consumer), but it must not be counted as a perf win.

## Phase 3 — Stripe deferral

- `apps/customer/lib/stripe-client.ts` created on `@stripe/stripe-js/pure` (9.13.0 has no
  exports map; `/pure` resolves by directory index — gate passed before the swap).
- Module-scope `loadStripe()` removed from `book-flow.tsx`, `booking-detail.tsx`;
  the `useState` initializer removed from `rating-prompt.tsx`. All four await sites
  (`book-flow:255`, `booking-detail:268`, `rating-prompt:47`, `rating-prompt:108` — one more
  than the census listed) now go through memoised `getStripe()`.
- Warm-ups: card-method pick in `book-flow`, `onPointerDown` of "Complete payment" in
  `booking-detail`.
- Bundle KB unchanged by design (the library code was already bundled); the win is that
  importing no longer *fires* `js.stripe.com/v3` at module scope. Asserting the request no
  longer fires needs a network trace — human pass, per the plan (a chunk grep cannot
  distinguish this).
- `pnpm -r typecheck` ✓ · 295 vitest ✓ · production build ✓.


## Phases 4–8 — execution deltas

### Phase 4 — inputs 16px
- `Input` + `Textarea` primitives: `text-sm` → `text-base` (`primitives.tsx`).
- Raw text-entry sweep: **12 sites** across messages (×4), booking-detail (×2),
  rating-prompt (×2), help search, catalog search, hero postcode gate. Census list was
  both incomplete (missed 5 text inputs) and over-inclusive (listed checkbox/range sites
  that must not change); the executed sweep classified all 26 raw `<input>/<textarea>`
  occurrences and fixed only text-entry ones.
- Ad-hoc patches normalised away: `login-form.tsx` (`text-base lg:text-sm` → primitive),
  `service-search.tsx` (`text-[16px] lg:text-[13px]` → `text-base`).
- Assertion sweep after: zero text-entry inputs below 16px in apps/customer.
- Not changed (observed gap): `Select` primitive still `text-sm` — outside plan scope,
  flagged for a follow-up.

### Phase 5 — buttons 48px
- Deleted `min-h-11` from the Button base string; `.tap` is now unopposed → sm/md Buttons
  render 48px. Also in the same base edit: `shadow-sm` off primary/success, `border-2` →
  `border-[1.5px]` on secondary, `disabled:opacity-50` → `-40`.
- Gate CORRECTION vs plan: `.min-h-11{` legitimately REMAINS in built CSS — 27 non-Button
  call sites (links/pills/labels) use it as their floor. The deterministic gate is the
  source-level one: no min-h-* inside `buttonStyles` (comment in primitives.tsx explains).
- Adjacent violations fixed: bookings Rate/Book-again buttons (40→48), carousel dots
  wrapped in 48px tap hit area, bookings tab pills lost their own `min-h-10`.
- Human pass still required: the 44→48 visual sweep across all three apps.

### Phase 6 — images
- thiings.co hotlinks eliminated: four tiles self-hosted at
  `public/images/why-us/*.webp`, 208×208, ~6–8.6KB each (source PNGs were ~1.5MB each).
- `next/image`: hero (×2, explicit w/h), login art (fill+sizes=50vw), category-grid icon
  tiles, services/[category] icon. Probe-pattern components untouched per plan.
- Avatars: 10 raw `<img>` sites gained `width/height/decoding="async"`.
- Upstream fix: `downscaleImage()` added to `@urban-assist/utils`; wired into customer AND
  provider avatar uploads (256px, q0.82; falls back to original File on any failure).
- `next.config.js`: `images.formats=['image/webp']`, no remotePatterns (none needed).

### Phase 7 — conformance + gate
- `scripts/design-lint.mjs` shipped, wired as `pnpm design:lint` into package.json and the
  CI static job beside typecheck/lint. Thresholds start at measured counts and ratchet down
  only. Scope comment explains why provider/admin are excluded.
- z-scale: tab bar → `z-tabbar`, StickyActionBar/StickyBookBar default → `z-sticky`,
  overriding call sites dropped or tokenised, full-screen sheets → `z-sheet`, cancel modal
  → `z-modal`. Local stacking contexts (z-10..30 inside relative parents) intentionally
  remain numeric. Raw global-layer z count: **27 → 1 documented exception (skip-link)**.
- Safe-area: subcategory jump button now includes `env(safe-area-inset-bottom)`; referral
  bottom bar gains `--tabbar-clearance`.
- `100vh` → `100dvh` at all 8 real sites (census said 6; two were `min-h-screen` class
  forms it missed). Page/loading pairs changed together.
- A11y: support-form "Remove attachment" `<p onClick>` → real button (48px tap);
  login phone input's label-overriding `aria-label` removed (Field labels it).
- 11px floor: Popular badges (service-card, subcategory-client) 10→11px with an erratum
  added to PLAN-service-card-unification.md resolving the doc contradiction in favour of
  §3; catalog meta now 11px on all breakpoints; mobile-home badge + price-meta raised;
  promo-banner badge raised (4th site the census missed). Avatar-initial circles kept by
  judgement (sized to circle, not body text).
- Tokens: Ember-50/100, Marine-50/100 promoted into globals.css + preset.
- why-us-reasons badge colors remapped to Palette v2 values (#D9A441 amber, #51646E muted,
  #6B8F6B success).

### Phase 8 — craft (executed subset)
- StickyActionBar value now `font-mono-utility tabular-nums` (GAP-MATRIX sticky-cart row).
- Wizard completed-step dot: amber → success semantics (`bg-success/15 text-success-deep`).
- Authored motion: `step-in` utility (exponential ease-out, transform/opacity, CSS-only so
  the reduced-motion clamp governs it) on the three wizard panels; their off-menu shadows
  moved to `shadow-card`.
- `caret-color` theming added next to the existing `::selection`.
- Error boundaries created for /bookings, /messages, /account, /browse,
  /services/[category] on the house ErrorState pattern (Sentry-wired).
- DESIGN-customer.md reconciliations decided & written: dual icon-family reality, ≥48
  icon-button floor, preset `.cjs` name, stripes-as-terminal-fallback, button radius
  `rounded-xl`, skeleton shimmer. globals.css font fallback Inter → Outfit.

## Deferred (honest list)

- Three hand-rolled modal surfaces → Dialog/BottomSheet migration (mobile-booking-summary,
  subcategory-jump-menu, site-header): interaction-preserving surgery needing its own
  reviewed pass + funnel QA; hazard documented, lint keeps pressure on via z tokens.
- GradientCard rebuild on tokens: single biggest Phase 8 item; deserves its own diff now
  that badgeColor carries Palette v2 values.
- Empty states for /saved, /referrals, /help, /services/[c]/[s]: per-surface copy decisions
  belong with the human funnel pass.
- `packages/ui` sideEffects tree-shaking: gated extra requires Lighthouse-before/after;
  baseline exists, comparison pending human run.
- isMobileUA unit test; Select 16px; remaining 27 shadow / 13 rounded-3xl desktop sites.
