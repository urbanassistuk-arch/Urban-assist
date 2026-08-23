# Plan: customer app mobile conformance, perf, a11y & craft (for Codex execution)

Goal: bring `apps/customer`'s mobile experience fully back in line with the design system
the repo has already committed to, close the perf and a11y gaps, and add small craft the
spec doesn't cover. This is **refinement, not redesign**: `docs/DESIGN-customer.md` is the
spec of record (301 lines, verified WCAG contrast matrix) and the token layer
(`packages/ui/src/globals.css` + `tailwind-preset.cjs`) is mature. **Keep the visual world
exactly; fix where code drifts from it.** Scope: mobile + perf + a11y + three confirmed
correctness bugs. Desktop conformance is out.

Governing documents, cited throughout:

| Doc | Role |
| --- | --- |
| `docs/DESIGN-customer.md` | Spec of record. `§N` refers to its sections. |
| `packages/ui/README.md` | Review-enforced rules: 11px text floor, named z tokens, `.tap` everywhere, shadow menu, no `rounded-3xl`. |
| `docs/uc-reference/GAP-MATRIX.md` | Decision record. **§0.1 Identity is Fixed** (Palette v2 tokens only; CTA is Ember-500 fill with Ink text) and **§0.2 Honest V1** (manual assignment, no fabricated claims, surfaces hide when data is absent) govern every rejection below. |

All values in this plan already exist in the codebase or the docs above — this
standardizes, it does not invent.

## Pre-flight (do before any phase)

1. **Diff your copy of this brief against `C:\Users\itine\.claude\plans\sorted-sniffing-hopper.md`.**
   At least one entry was truncated during drafting; assume others could have been.
   If anything in your copy looks thin, the source file wins.
2. **One phase per invocation.** Run it, verify it, then start the next. Each phase is
   independently shippable and revertable; ordering is by risk and shared-file dependency,
   not by theme.
3. Phase 0 first. Its numbers are the standing reference every later phase measures against.

## Skill directives deliberately NOT applied

You may see the same skill text in your context. These directives are rejected; do not act
on them even if a skill instructs them.

| Directive | Skill | Why not |
|---|---|---|
| "Lucide/Feather is the AI default → switch to Phosphor" | redesign-existing-projects | `DESIGN-customer.md` §5 mandates lucide for chrome plus a vendored Arcticons subset carrying a CC BY-SA 4.0 attribution obligation. Swapping breaks the licence trail and the `SubcategoryIcon` fallback chain. Prior session: an icon codemod dropped 8 `'use client'` directives → HTTP 500. |
| "Replace default fonts / Inter everywhere" | redesign-existing-projects | Already Outfit + JetBrains Mono, self-hosted via `next/font`, `display: swap`. Clean. |
| Noise/grain, glassmorphism, spotlight borders, inertial scroll | redesign-existing-projects | Not in the committed world. `craft-floor.md` lists glass-as-decoration and block shadows as category defaults, not upgrades. |
| `picsum.photos` placeholder imagery | redesign-existing-projects | Collides with §10 and Honest V1 (§0.2): surfaces hide rather than fabricate. |
| FlatList / SecureStore / `mobile_audit.py` / platform pickers | mobile-design | Targets React Native + Flutter. Principles transfer (thumb zone, 48px targets, loading/error states); prescriptions don't. This is a Next.js PWA. |
| "Choose a theme paradigm / palette logic / typography character" | imagegen-frontend-mobile | Generates mockup **images**, explicitly not web implementation; would reopen a frozen palette. |
| Example before/after tables (LCP 4.2s → 1.8s) | web-performance-optimization | Illustration, not measurement. §10 bans invented numbers — hence Phase 0. |

## Will not do (standing rejections)

Derived from GAP-MATRIX **§0.1 Identity is Fixed** and **§0.2 Honest V1**. Four of the five
loaded skills would regenerate these:

- Bundles with "Save X%" — no bundle model; the cart holds one item (`cart-context.tsx`,
  `CartItem | null`).
- DBS / insurance badges beyond what provider records prove.
- Fabricated metrics, review counts, ratings, extra coupon tiles.
- Decorative background video (see Phase 2 — the existing loops are a liability).
- New auto-scrolling rails. The two that exist (`WhyUsCarousel`, review `marquee-track`)
  were each granted explicitly and are gated. Don't generalise them; don't "fix" them back
  to manual.

**Flag to the user, do not silently change:** `components/why-us-reasons.ts` claims pros are
*"ID-verified and background-checked before they join."* Only "Vetted" is backed by a real
workflow, and §7 says trust copy must not make claims provider records don't back.
"Background-checked" reads as DBS. This renders in both trees. Content-truth decision for
the user, not a design fix.

## Shared-file collisions — respect the order

| File | Touched by | Rule |
|---|---|---|
| `packages/ui/src/primitives.tsx` | Phase 4 (Input 16px), Phase 5 (Button 48px) | Sequential. 4 then 5. |
| `components/why-us-reasons.ts` | Phase 6 (`imageUrl` self-hosting), Phase 7 (three off-palette `badgeColor`s) | Sequential. 6 then 7. |
| `components/ui/gradient-card.tsx` | Phase 8 (rebuild on tokens) — and it is the *consumer* of both edits above, rendering those images at `w-[104px]` | Must come after both. Do not start 8's GradientCard work until 6 and 7 have landed. |

---

## Phase 0 — Baseline (no source changes)

Nothing downstream is evaluable without it, and a baseline taken after Phase 1 is worthless.
Record **literal numbers**, committed under `docs/perf/baseline-2026-08-23/`.

1. `pnpm --filter @urban-assist/customer build && … start`
2. Lighthouse **mobile** for `/`, `/book/[serviceId]`, `/bookings/[id]` — with an **iPhone UA
   for `/`** (see Verification; resizing alone renders the desktop tree).
3. Per-route client JS. This is the bundle analyzer — no new dependency:
   ```js
   const m=require('./.next/app-build-manifest.json'), fs=require('fs');
   Object.entries(m.pages).map(([r,f])=>[r, Math.round(f.filter(x=>x.endsWith('.js'))
     .reduce((a,x)=>a+fs.statSync('.next/'+x).size,0)/1024)])
     .sort((a,b)=>b[1]-a[1]).forEach(([r,kb])=>console.log(kb+'KB '+r));
   ```
   Current top lines, to confirm and commit: `/layout` **1201 KB** ·
   `/(dashboard)/book/[serviceId]/page` **1234 KB** · `/(dashboard)/page` **1058 KB** ·
   `static/chunks` total **3.3 MB**.
4. `grep -bo '\.tap{\|\.min-h-11{' .next/static/css/*.css` (feeds the Phase 5 evidence).
5. `ls -la public/media/loops public/*.png public/*.svg app/icon.png`

## Phase 1 — Correctness (three confirmed bugs)

### 1. Bookings list shows the category, not the booked service

`app/(dashboard)/bookings/page.tsx:41` selects `category:service_categories(name)` and `:94`
renders `{b.category?.name ?? 'Service'}` as the row title. A booking for "Deep Clean —
3 Bed" therefore displays as "Cleaning", and every cleaning booking looks identical.

The join keys are already on the row and the table:

- `provider_service_id` is already selected at `:41` (used at `:110` for the Book-again link).
- `bookings.service_sku_id` exists — `supabase/migrations/202607210007_service_sku_hierarchy.sql:52`
  — and `app/api/bookings/route.ts:11,34,42` accepts either key, so a booking carries one or the other.
- Name columns, confirmed against `app/(dashboard)/book/[serviceId]/page.tsx`:
  `service_skus.name` (`:35`) and legacy `provider_services.title` (`:16`).

Fix: add `service_sku_id` to the select plus both name joins, and title the row by
`sku.name ?? providerService.title ?? category.name`. Keep the category as the secondary
line — don't drop it. Preserve the existing `?? 'Service'` terminal fallback; pre-SKU legacy
rows exist and must not render blank.

Note: the same file has Phase 5 items at `:107` and `:112` (`min-h-10` buttons). Leave them
for Phase 5 so the diffs stay separately revertable.

### 2. UK-only checkout accepts a non-UK address — data integrity

`components/address-form.tsx`: `UK_POSTCODE_RE` (`packages/utils/src/format.ts:140`) is
tested only in `lookup()` at `:42`. Two buttons set `manual = true` and bypass it (`:176`,
`:258` — the second renders on first paint). `save()` at `:87` does no format check; the Save
guard at `:245` checks presence only. Postcode `700001` / city Kolkata inserts cleanly, and
`lat`/`lng` stay `null` (cleared at `:52`), silently breaking radius-based matching.

Fix, both layers — this is a direct `supabase().from('addresses').insert()` (`:93`) with no
API route in between, so client-only is not a fix:

- Re-test `UK_POSTCODE_RE` inside `save()`; extend the `:245` guard so Save stays disabled
  until the postcode is format-valid; show the existing inline error style.
- Server-side: a migration adding a `CHECK` constraint on `addresses.postcode` mirroring the
  canonical regex (JS and SQL can't share the constant; state that in the migration comment).

### 3. SEND OTP enabled for invalid input

`app/login/login-form.tsx:221` guards on `!phoneVal` (empty only). The correct pattern is 17
lines below at `:241` (`otp.length < 6`). Use
`disabled={loading || !selectedCountry.validate(phoneVal)}`, reusing the validators at `:29`
(GB) and `:37` (IN). Keep the post-submit error message — the button state is an addition.

**Gate:** `pnpm -r typecheck && pnpm -r lint && pnpm test && pnpm --filter @urban-assist/customer build`.
Manual: save `700001/Kolkata` → blocked; GB number `07…` and IN number accepted; OTP button
disabled until valid digits.

## Phase 2 — Static assets (+ one import move)

Zero code risk, the largest byte wins, nothing depends on it. Verified tooling: Python 3.14 +
Pillow 12.2 present; `scripts/convert-to-webp.py` / `scripts/export-webp.py` are the house
pattern wired to `pnpm images:convert` / `pnpm images:webp`. No new dependency and **no new
artwork** anywhere in this phase.

- `apps/customer/app/icon.png` — 434KB at 1254×1254, served as the favicon on every route via
  Next's file convention. Missed by the first census; the single cheapest large win. Resize
  to 512×512 and re-encode.
- `public/icon-192.png` and `icon-512.png` are byte-identical, both 434KB, both actually
  1254×1254, both mis-declared in `manifest.webmanifest:10-11`. Resize each to its declared
  size; the declarations then become true. (The manifest declares no `purpose`, so there is
  no maskable icon.)
- `public/login-bg.png` 631KB. Caveat: it is also the OG image (`layout.tsx`
  `openGraph.images`). Scrapers want PNG/JPEG ≥1200×630 — **do not convert it to webp**.
  Either resize + re-encode the PNG, or split into `login-bg.webp` for the page and a
  correctly sized `og.png` for metadata.
- `public/urban-assist.svg` 608KB — a raster wrapped in SVG;
  `scripts/export-webp.py` exists for exactly this. Code change too:
  `packages/ui/src/logo.tsx:4` imports `../assets/urban-assist.svg`. Check
  `packages/ui/assets/` for the real source first.
- **19.3MB of video.** `electrical-loop.mp4` 9.67MB and `plumbing-loop.mp4` 9.59MB against
  §6's own ≤2MB rule (`cleaning-loop.mp4` 2.99MB is also over). Live on
  `/services/[category]:91` and service-detail `:136`. **`ffmpeg` is not installed —
  verified. Do not propose a Node ffmpeg dependency.**

  Interim fix you *can* ship — **both halves; the visual outcome is known because the render
  path was read**: remove `'electrical'` and `'plumbing'` from `LOOP_SLUGS`
  (`apps/customer/lib/media-manifest.ts:14`) **and** delete the two mp4s. At
  `services/[category]/page.tsx:88`, `<ServiceImage variant="card" priority>` renders
  **unconditionally** and `<VideoLoop>` overlays only when `hasLoop(slug)` — with the slug
  removed those categories fall back to the designed 16:10 card art, which the comment at
  `:66` describes as the intended fallback. **No hole, no 404.** Deleting the mp4s *without*
  the manifest edit would leave `VideoLoop` mounted and 404 on first intersection — exactly
  what that manifest exists to prevent. Hence both, not either. One line plus two deletions,
  trivially reversible when a compliant encode arrives.
- Move `import '../bones/registry'` out of `app/layout.tsx:3`. `bones/registry.ts` carries
  `"use client"`, so a ~432KB package plus its JSON lands in the root-layout client chunk on
  **every route** — while only `/login` uses a skin. Move it into the login tree.

**Gate:** asset size + `PIL.Image.open().size` assertions recorded next to the Phase 0 `ls`;
per-route KB delta against Phase 0 (expect the root-layout drop from the registry move);
zero requests for either deleted mp4 on `/services/electrical` and `/services/plumbing`.

## Phase 3 — Stripe deferral

The census's diagnosis is right about the symptom and wrong about the mechanism, and the
obvious fix is a no-op. `@stripe/stripe-js@9.13.0`'s entry does
`Promise.resolve().then(() => getStripePromise())` at module scope: **importing the package
injects `js.stripe.com/v3` whether or not `loadStripe()` is ever called.** Memoising
`loadStripe` behind a getter changes nothing — which is also why `rating-prompt.tsx:37` (a
`useState` initializer, *not* module scope, contrary to the census) never helped.

Both halves required. Add `apps/customer/lib/stripe-client.ts`:

```ts
import { loadStripe } from '@stripe/stripe-js/pure';
let p: ReturnType<typeof loadStripe> | null = null;
export function getStripe() {
  if (!p) p = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || 'pk_test_placeholder');
  return p;
}
```

Then swap `await stripePromise` → `await getStripe()` at the three await points, all already
gated inside effects: `book-flow.tsx:257` (on `paymentSecret`),
`booking-detail.tsx:269` (on `paySecret`), `rating-prompt.tsx:48` (on `selectedTip`). No
race — the await point is byte-identical; only the promise's creation moves later, and the
module-level memo satisfies Stripe's "don't recreate on render" guidance. `#retry-card-element`
is unaffected: `card.mount()` runs after the same await, in the same effect.

**Gate the whole phase on one check run first:** `@stripe/stripe-js` 9.13.0 has no `exports`
map, so `/pure` resolves by directory index. Run `pnpm -r typecheck` as step one — if it
fails, the item changes shape (fallback: `next/dynamic` the payment sub-tree).

Warm-up so the cost moves rather than merely shifts: fire-and-forget `getStripe()` when the
user picks the card method in `book-flow`, and on the retry button's `onPointerDown` in
`booking-detail` — otherwise the v3 download serialises *after* the PaymentIntent round-trip
instead of overlapping it.

Honest caveat to record: `/pure` opts out of Stripe's automatic script injection, reducing
Radar's cross-page signal collection. Stripe.js only loaded on 3 routes here so the delta is
small — say it rather than let someone discover it.

## Phase 4 — Inputs at 16px (iOS zoom)

Not a design change: §244 already says *"Inputs: … 16px text (prevents iOS zoom)"*,
unqualified. `packages/ui/src/primitives.tsx:116` defaults to `text-sm` (14px), and
`Textarea` (~`:130`) has the identical bug with no call-site patch anywhere.

What makes or breaks this phase: **14 `<Input>` call sites vs 25 raw `<input>`.** Fixing the
primitive covers 14. The high-traffic *mobile* text inputs are raw and carry their own
`text-sm` — message composer (`messages-client.tsx:372`), help search (`help/page.tsx:122`),
`postcode-gate.tsx:76,115`, `catalog-client.tsx:189`, `browse-client.tsx:172,190,216,440`,
`booking-detail.tsx:679,731,782`, `rating-prompt.tsx:268`. Any claim of "iOS zoom fixed"
without the raw sweep is a false claim. Leave checkbox/radio inputs alone. Normalise the two
ad-hoc patches so the pattern isn't reintroduced: `login-form.tsx:190` and
`service-search.tsx`.

Desktop impact is bounded: inputs are already 48px tall via `tap`, so row height doesn't
change — only glyph size and placeholder width. Eyeball `address-form.tsx`, account profile
fields, `support-form.tsx`, `login-form.tsx` for placeholder truncation.

Rejected alternative, document it: `text-base pointer-fine:text-sm`. Tailwind 4.3.3 ships
`pointer-fine`, and it would additionally cover iPad landscape ≥1024px that the existing
`lg:` patches miss — but it deviates from a frozen spec and introduces a variant nothing
else uses.

## Phase 5 — Buttons at 48px

Resolved empirically, not by argument. `primitives.tsx:9` carries both `tap` (48px) and
`min-h-11` (44px). From the committed build: `.tap{min-width:48px;min-height:48px}` at byte
16658, `.min-h-11{min-height:calc(var(--spacing) * 11)}` at 16763. Tailwind v4 sorts
`@utility` blocks by property, so `.tap` lands in the `min-width` slot immediately *before*
the `min-h-*` group — deterministic, not build-order-dependent. Equal specificity, later
wins: **`min-h-11` wins, and every Button in three apps is 44px today**, against §9 and the
README's own "every interactive element carries `.tap` (48px)".

Fix: **delete `min-h-11` from the base string.** `.tap`'s `min-width:48px` is already
unopposed, so only height changes, and only for `size="sm"`/`"md"` (+4px); `lg` and `block`
are already ≥48 via `py-3 + text-base`. The ~15 call sites passing `min-h-12` are unaffected
— `twMerge` treats `min-h-*` as one group and already strips the base, while `.tap` isn't a
class it recognises so it's never stripped. Deliberate overrides keep winning. **Do not**
raise `.tap`'s specificity to force a win; that makes every future `min-h-*` override
unpredictable across three apps.

Two adjacent violations that will *not* self-heal (twMerge strips the base, so they stay):
`bookings/page.tsx:107,112` use `size="sm" className="min-h-10"` = **40px** — remove
`min-h-10`; and `mobile-home.tsx:792` carousel dots are `h-6 w-6` = 24px — wrap the 6px dot
in a 48px `tap` hit area.

Three more drifts in the same base class, same edit: `primary` and `success` carry
`shadow-sm` (off-menu per the README); `secondary` uses `border-2` where §7 says 1.5px;
`disabled:opacity-50` where §8 says 40%.

Placed last of the primitives because it's the one needing a human visual pass across all
three apps — bundling earlier blocks everything behind that review. Look at sm/md buttons in
vertically tight rows: sticky bottom bars (`--tabbar-clearance` 3.5rem = 56px leaves 4px
around a 48px button), card footers, inline row actions. Note buttons will now *match*
inputs in side-by-side rows (e.g. `messages-client.tsx:372`) — an alignment improvement.

**Gates:** deterministic — re-run the Phase 0 byte-offset grep and assert `.min-h-11{` no
longer appears in the built CSS; `pnpm -r typecheck && pnpm test` green.

## Phase 6 — Images

Sorted by one constraint the census missed: avatars come from
`sb.storage.from('avatars').getPublicUrl(path)` (`account-client.tsx:277`) — user-generated,
unbounded distinct source URLs, and Vercel bills `next/image` per distinct source
transformed. That decides the tiers.

- **Convert to `next/image`** (bounded local art, known intrinsics): `hero.tsx:90,100`
  (desktop, fixed containers — explicit `width`/`height`, not `fill`), `login/page.tsx:12`
  (`fill` + `sizes="50vw"`), `category-grid.tsx:216,267,289,357` and
  `services/[category]/page.tsx:74`.
- **Keep raw `<img>`, add `width`/`height` + `decoding="async"`** — all 9 avatar sites
  (`account-client.tsx:348`, `booking-detail.tsx:514`, `messages-client.tsx:171,297`,
  `saved/page.tsx:94`, `rating-prompt.tsx:176`, `browse-client.tsx:278,337`,
  `provider-profile-client.tsx:100,186`). The win here is CLS, not bytes. `unoptimized`
  `next/image` buys nothing over a sized `<img>` and costs a wrapper — reject it.
- **Off-limits as a rule, not per-site:** `packages/ui/src/service-image.tsx:96`,
  `components/step-art.tsx:21`, `components/review-avatar.tsx:49` all use the same
  mount-probe pattern — `ref={el => { if (el && el.complete && el.naturalWidth === 0)
  advance() }}` plus a `key`-remount per source — to catch images that 404 *before* React
  hydrates and attaches `onError`. `next/image` interposes its own error handling and does
  not preserve this. `service-image.tsx` additionally carries a `ponytail:` comment stating
  plain `<img>` is the decision. `SubcategoryIcon` (`subcategory-icon.tsx:191`) is
  manifest-gated with no probe so it *could* convert — low value in dense grids, defer.
- **The four thiings.co hotlinks** (`why-us-reasons.ts:19,30,41,52`) are
  `https://www.thiings.co/_next/image?url=…&w=320&q=75` — images pulled through *someone
  else's* Next deployment off *their* blob store. **Do not add a remotePattern**; that takes
  a hard runtime dependency on a third party staying up. Mobile-critical:
  `mobile-home.tsx:764–789` renders all four in the carousel, and `gradient-card.tsx:105`
  displays them at `w-[104px]` while fetching the `w=320` variant. Technical fix: self-host
  at ~208px webp via `pnpm images:convert`. Frame the flag accurately for the user:
  hotlinking someone else's blob store is the live exposure *today* — self-hosting doesn't
  create a licensing question, it just makes an existing one visible. The real decision is
  whether these four images belong in the product at all.
- **`images` config:** if thiings is self-hosted and avatars stay raw, **no remote images
  remain and `remotePatterns` isn't needed at all.** Add only
  `images: { formats: ['image/webp'] }`. If a later phase converts avatars, derive the host
  from `NEXT_PUBLIC_SUPABASE_URL` and **guard the `new URL()`** — CI builds where that env
  may be absent, and an unguarded throw in `next.config.js` fails with an opaque error.
- **The real avatar fix is upstream.** `handleAvatarUpload` (`account-client.tsx:261–286`)
  accepts up to 5MB and uploads the raw file; a 5MB phone photo renders in a 40px circle,
  and `messages-client.tsx` renders a list of them. Client-side canvas downscale before
  upload — zero deps, ~20 lines — fixes all new uploads; mirror in
  `apps/provider/app/(app)/account/page.tsx:188`. Supabase Storage transformations are the
  alternative but are paid-plan dependent; flag, don't assume.

## Phase 7 — Conformance sweep + a gate that holds it

Framing: almost nothing here is a new rule. `packages/ui/README.md` already writes down —
under *"These are enforced in review. Each one exists because breaking it shipped a real
defect"* — the 11px floor with `text-[10px]` banned, "use the named z-index tokens, not
numbers", `.tap` on every interactive element, `shadow-sm|md|lg|xl` off-menu, no
`rounded-3xl`. The code violates most of them. The gap isn't knowledge; it's that "enforced
in review" is enforced by nobody.

Measured violations, so the gate starts at the real number and ratchets down rather than
failing CI on day one:

| README rule | Now |
|---|---|
| `text-[10px]` / `text-[9px]` banned | **8** |
| Named z tokens, not numbers | **27** raw vs 6 tokenised |
| `shadow-sm\|md\|lg\|xl\|xs\|inner` off-menu | **33** |
| No `rounded-3xl` | **13** |
| `--tabbar-clearance`, never hardcoded `3rem` | **0** — clean, keep it |
| No `<link>` to fonts.googleapis.com | **0** — the one grep hit is a comment at `layout.tsx:8` explaining why there isn't one. Match `<link`, not the bare domain. |

**The durable deliverable is `scripts/design-lint.mjs`** (plain node, no new dependency) run
as `pnpm design:lint` and added to the `static` job in `.github/workflows/ci.yml` beside the
existing `pnpm -r typecheck` / `pnpm -r lint` — which already carries the comment "Enforced,
not advisory. next.config.js sets eslint.ignoreDuringBuilds, so a build will never catch
these." Same idiom. Without it every fix re-drifts, exactly as it did between the
2026-08-05 plan and now.

**Scope it to `apps/customer` + `packages/ui`, with a comment saying why.** The counts above
are measured for those two only. `apps/provider` and `apps/admin` share the preset, the
README and that same CI job, and their counts are unmeasured — a repo-wide gate would fail
CI on day one on code this plan never audited. Keep the scope narrow now and widen in a
later pass, or add a provider/admin count to Phase 0 so the starting threshold is real.
Do not widen silently.

Items in the sweep:

- **The z-scale is defined and effectively unused — and the stack is inverted.** Tab bar is
  `z-50` (`app-shell.tsx:126`) while `StickyActionBar` defaults to `z-40`
  (`sticky-action-bar.tsx:13`), so every sticky CTA sits *below* the tab bar; intended order
  is `tabbar 40 < sticky 45`. Same stacking class as the buried-Continue bug fixed in
  `2aa0952` — that fix was positional, not structural, so the hazard is live for every new
  bar. `global-mobile-cta.tsx:38` and `account-client.tsx:475` already use tokens; copy those.
- **Three hand-rolled modal surfaces with no focus trap**, while the correct primitive
  exists. `packages/ui/src/overlay.tsx` builds `Dialog`/`BottomSheet` on native `<dialog>` +
  `showModal()` — focus trap, Esc, inert background for free. But `mobile-booking-summary.tsx:62`,
  `subcategory-jump-menu.tsx:74`, `site-header.tsx:95` each hand-roll `role="dialog"` with a
  manual Escape handler and body-overflow lock, and no trap — keyboard focus walks out into
  the page behind. `mobile-booking-summary` is the mini-cart Continue sheet, a core funnel
  surface. Only `book-flow.tsx` and `booking-detail.tsx` use the primitive today.
- **`100vh` → `100dvh`**, six sites: `messages-client.tsx:146` (`h-[calc(100vh-8rem)]` — a
  chat pane, the exact `dvh` scenario), `subcategory-client.tsx:134` + its `loading.tsx:5`,
  `login/page.tsx:9` + `login/loading.tsx:5`, `coming-soon/page.tsx:13` + its `loading.tsx:5`.
  Change each page/loading pair together or the skeleton shifts on swap.
  `global-error.tsx:27` uses an inline `minHeight: '100vh'` — low impact, convert while
  passing. The codebase already uses `min-h-dvh` correctly in three places; stragglers, not
  a decision.
- **Safe-area misses:** `subcategory-jump-menu.tsx:55` uses `var(--tabbar-clearance)` but
  omits `env(safe-area-inset-bottom)`; `referral-client.tsx:198` sits at `bottom-0` with no
  tab-bar clearance at all.
- **A11y:** `support-form.tsx:150` is a `<p onClick>` "Remove attachment" — not focusable,
  no role, no key handler, ~11px hit area; the only such element in the app. Avatar `alt=""`
  where the image is inside the link's accessible name (`messages-client.tsx:171,297`,
  `saved/page.tsx:94`) — leave cases where the provider name is adjacent.
  `login-form.tsx:186` puts an `aria-label` on an Input already inside `<Field label=…>`, so
  it *overrides* the visible label; same text today, silently desyncs the moment the label
  changes.
- **The 11px floor, 8 sites, three ways.** Two — `service-card.tsx:46`,
  `subcategory-client.tsx:375` — are the "Popular" badge, and
  `docs/PLAN-service-card-unification.md` explicitly specifies `text-[10px]` for it while
  §3 sets an 11px floor. Those two docs contradict: resolve it in the doc, don't quietly
  change one side. `catalog-client.tsx:287` is already `sm:text-[11px]` so only mobile
  violates; `hero.tsx:108` is desktop (out of scope); `mobile-home.tsx:224,353` are
  straightforward. `mobile-home.tsx:498` / `testimonials.tsx:83` are avatar initials sized
  to the circle — judgement, not body text.
- **320px audit:** 140 `whitespace-nowrap` / `overflow-x-auto` / fixed-px occurrences across
  40 files, concentrated on mobile-primary routes (`mobile-home.tsx` ×24,
  `subcategory-client.tsx` ×9, `book-flow.tsx` ×9, `messages-client.tsx` ×9). Most are
  intentional snap rows paired with `scrollbar-none` — the deliverable is a checked list,
  not a blanket rewrite.
- **Off-token hex, 32 sites.** Most are ramp shades the doc defines but never tokenises
  (Ember-50/100 `#FFF3EF`/`#FFE3D9`, Marine-50/100 `#EEF5F9`/`#D6E7F0`) — **add the missing
  tokens** rather than hunt call sites. Two census corrections, both verified: the flagged
  `#FF5733` is a JSDoc example, not a rendered colour; but `why-us-reasons.ts` carries three
  genuinely off-palette *rendered* badge colours — `#F59E0B`, `#4B5563`, `#10B981` (stock
  Tailwind amber-500 / gray-600 / emerald-500). Only `#004E72` is ours. Map to `amber` /
  `muted` / `success` and the `-deep` text variants; `badgeColor` is typed as a free
  `string`, which is what invites this.

**Do not "fix" — already correct, several with documented rationale:** `Reveal` and the
reduced-motion delay clamp (`globals.css:227`), the `next/font` setup, `Field` label wiring,
the skip link (`app-shell.tsx:76`), `useConfirm` replacing `window.confirm`, and the
deliberate absence of any date library (native `Intl` via `@urban-assist/lib`).

**Gate:** `pnpm design:lint` passes at the starting thresholds; each swept class strictly
below its Phase-start count; CI static job green.

## Phase 8 — Craft

Everything above is conformance. This is the signed-off addition: small, high-signal,
inside the committed world.

- **Browser surfaces.** Measured: `::selection` is themed (`globals.css:75`) and that's the
  only one. Zero `caret-color` in source; the only `::-webkit-scrollbar` rules are
  `display:none` inside `scrollbar-none`/`marquee-track` — hiding, not theming;
  `underline-offset` untouched. Per `craft-floor.md` these are the cheapest signal a page
  was built rather than assembled, and the ones models skip most reliably.
- **`tabular-nums`** — measured: zero uses in source. Concrete anchor:
  `sticky-action-bar.tsx:54-55` renders `StickyActionMeta`'s *label* in `font-mono-utility`
  but its *value* in plain `text-lg font-extrabold`, while GAP-MATRIX adopted the sticky-cart
  row with "total price in JetBrains Mono". That's the one number on screen that changes as
  the user edits the booking.
- **Empty states with real composition** for the four surfaces that hand-roll or omit them:
  `/saved` (both tabs), `/referrals` (empty ledger), `/help` (no tickets),
  `/services/[c]/[s]` (no SKUs). `EmptyState` exists (`primitives.tsx:260`);
  `bookings/page.tsx:19` shows the per-context copy-map pattern.
- **Error boundaries** for the groups with none: `/bookings`, `/messages`, `/account`,
  `/services/*`, `/browse`. Use `ErrorState` (`primitives.tsx:318`) — deliberately distinct
  from `EmptyState` (`role="alert"`, danger ring, retry).
- **One authored motion moment.** Booking-wizard steps are plain conditional blocks
  (`book-flow.tsx:577` and siblings) that swap with **no transition**, while the progress dot
  above animates (`animate-pop-in`, `:528`) — the panel the user is looking at is the only
  thing that doesn't move. Exponential ease-out from an already-visible default,
  `transform`/`opacity` only, and **checked in JS** if any timing is JS-driven: the global
  CSS clamp cannot catch JS motion, a trap §223 already records for the rotating search
  placeholder.
- **Wizard step semantics read backwards.** `book-flow.tsx:530` renders a *completed* step as
  `bg-hairline text-amber-deep`; per §8, amber is pending/in-progress and success green is
  done, so a finished step signals "still working". Swap to `success-deep`.
- **`components/ui/gradient-card.tsx` — the most off-system component, on the mobile
  critical path** (`mobile-home.tsx:771` "Why Urban Assist" carousel; also desktop
  `why-us.tsx:25`). A shadcn drop-in: stock Tailwind gradients outside every ramp,
  `shadow-sm`/`hover:shadow-lg`, `border-black/5` (§2.4: never pure black), a local `cn`
  from `@/lib/utils`, and a free-hex `badgeColor` prop. Bringing it onto tokens is a craft
  win; it is also the customer app's only `framer-motion` import.
- **Type-scale drift, name it without a blanket rewrite:** ~253 arbitrary `text-[Npx]` sites
  vs ~380 token uses, 22 distinct pixel sizes, and **no `fontSize` key in the preset at
  all** — the doc's scale lives only in prose. Floor violations are Phase 7; consider
  promoting the scale into the preset so it's expressible.
- **Doc↔code drift to reconcile in `DESIGN-customer.md`** — decide per item, don't silently
  diverge: §5 says lucide-only chrome but `packages/ui` is Hugeicons-exclusive; §7 says
  button radius 10px, code uses `rounded-xl` 14px; §7 says inputs 12px radius / 16px text,
  code is 14/14 (Phase 4 fixes the 14px half); §5 says icon buttons 38–48px while §9
  mandates ≥48 (contradictory floor); §6 says diagonal-stripe placeholders are "retired" but
  `service-image.tsx:19–22` still ships `STRIPES` as terminal fallback with `stripeType` as
  a public prop; §7 says skeletons are `animate-pulse` but `Skeleton` defaults to shimmer;
  the doc references `tailwind-preset.js` three times and the file is `.cjs`;
  `globals.css:62` falls back to `'Inter'` while the preset falls back to `'Outfit'`.

## Gated extra — `packages/ui` tree-shaking

`packages/ui/src/index.ts` is a 20-line `export *` barrel with **no `sideEffects`
declaration**, so importing `Button` pulls the whole graph: `animated-icon` →
`@hugeicons/react`, `live-status-track` → `framer-motion`, `arcticons` (27KB source),
`video-loop`, `before-after`, `promo-banner`. Verified no CSS imports exist in
`packages/ui/src`, so `"sideEffects": ["*.css"]` (array form, defensively) is safe.
**Gate on the Phase 0 KB table showing a real delta — if the numbers don't move, drop it
rather than ship a claimed win.**

## Explicitly not worth doing

- Consolidating the two icon families. Both ESM with `sideEffects: false`;
  `@hugeicons/core-free-icons` ships 5,448 per-icon files; `lucide-react` is already in
  Next's default `optimizePackageImports`. Large migration cost across three apps, no
  evidence of a win.
- **Deleting `AnimatedIcon`.** The census's "zero usages" was scoped to `apps/customer`.
  Verified: 121 occurrences across 25 files in `apps/provider`, plus three internal
  `packages/ui` consumers (`before-after`, `live-status-track`, `promo-banner`). Deleting it
  breaks the provider app — the most dangerous line in this handoff if left uncorrected.
- Dropping `lucide-react` from `packages/ui/package.json` is fine hygiene (zero imports
  there), but it **does not shrink the customer bundle** — the customer app imports lucide
  directly. Don't let it be counted as a perf win.
- Touching `cobe`. It's in `become-provider-section.tsx`, desktop-tree only, so mobile never
  downloads its chunk; and `visual-lifecycle.test.tsx` mocks it, so a `next/dynamic` change
  costs a test edit for zero mobile benefit.
- Ripping out `framer-motion`. On mobile via GradientCard, but it's two components — a
  refactor, not a refinement. Observation only (Phase 8's GradientCard work may remove it as
  a side effect).
- The 402KB Sentry root-layout chunk (`static/chunks/8220-*.js`) — largest single client-JS
  item, on every route. `next.config.js` already applies `bundleSizeOptimizations` + replay
  stripping. One line and a pointer here; it will eat the plan if let in.
- ffmpeg video re-encode by Codex — tool absent; human or CI.
- `pointer-fine:` inputs and `unoptimized` `next/image` avatar wrappers — see Phases 4 and 6.

## Verification

**The trap, stated as a rule:** `isMobileUA()` (`apps/customer/lib/device.ts`) is read at
`app/(dashboard)/page.tsx:59` and **nowhere else**. For `/` you must set a UA matching
`/Mobi|Android|iPhone|iPad|iPod/i` — resizing to 390px without one renders
Hero + CategoryGrid + WhyUs + Testimonials + Footer, the desktop tree, and you review a page
no phone ever sees. For every other route it's one responsive tree; resize alone is valid.

Codex asserts itself after **every** phase:

1. `pnpm -r typecheck && pnpm -r lint && pnpm test`
   (note `next.config.js:28` sets `eslint.ignoreDuringBuilds` — lint only runs here and in CI).
2. `pnpm --filter @urban-assist/customer build`
3. Per-route KB delta against the Phase 0 table.
4. Phase-specific gates: asset sizes + `PIL.Image.open().size` (P2); built-CSS byte-offset
   grep (P5); `design-lint` thresholds (P7).
5. Cheap and in-pattern, worth adding: a unit test for `isMobileUA` — 13 vitest files exist
   and none covers the one function that splits trees. `visual-lifecycle.test.tsx` and
   `booking-detail.test.tsx` are the two that notice UI churn.

Human/browser pass — documented, not skipped:

- Real iOS Safari focus-zoom (no static proxy exists).
- Lighthouse mobile re-run, diffed against Phase 0.
- The 44→48px button sweep across all three apps.
- Confirming Stripe's v3 request no longer fires on booking-route entry — a chunk grep still
  finds the string, so this needs a network trace.
- Full funnel at 390×844 **and** 320px under an iPhone UA: home → category → subcategory →
  add to cart → login (OTP `123456`, customer `919876543210`) → 3-step wizard → cash booking
  → bookings list (SKU titles visible) → detail; plus `/account` subviews, `/messages`
  thread, `/browse` filter sheet.

Worth telling the user, not fixing here: 13 vitest files, all in `apps/customer/lib`, and
**no E2E of any kind** — the revenue path has zero automated end-to-end coverage. Separate
work, not a design pass.

## Files this plan creates or edits

- `apps/customer` + `packages/ui` sources per phase; `supabase/migrations/` (Phase 1 CHECK);
  `scripts/design-lint.mjs` + `.github/workflows/ci.yml` (Phase 7);
  `docs/perf/baseline-2026-08-23/` (Phase 0 output).
- `DESIGN-customer.md` reconciliations land only in Phase 8, decided per item.

Out of scope: desktop conformance; provider/admin violation counts (unmeasured); ffmpeg
re-encodes; the Sentry chunk; dark mode; an E2E suite.
