# Urban Assist — Customer app UI/UX audit

**Date:** 2026-09-05 · **Branch:** `main` @ `6f6cf09` · **Scope:** `apps/customer` only (provider/admin only where a customer CTA links out).
**Method:** full source read of every customer route + component (3 parallel code passes: discovery, booking, account/states/legal), plus live inspection against the running dev server on `:3000` — desktop 1440×900 and iPhone 13 UA emulation at 390×844 (the home route UA-sniffs a different tree, so a narrow viewport alone is not enough). Home, /services, /browse, /services/cleaning, service detail, /book/[id], Chef on Demand, /cart, /bookings, /help, /coming-soon and a 404 were rendered and probed (headings, landmarks, tap targets, sticky-bar geometry, contrast, eager images, price strings).
**Status:** findings below were recorded as an audit-only pass, then fixed and merged to `main` as `88987e1` (PR #116). See [§Status](#status--2026-09-05-polish-pass-branch-polishcustomer-audit-2026-09-05) at the end for what shipped and what was deliberately left open.

Source of truth used for "on-brand": `packages/ui/src/globals.css` (tokens), `packages/ui/tailwind-preset.cjs`, `packages/ui/src/primitives.tsx`, `docs/DESIGN-customer.md`, `apps/customer/PRODUCT.md`.

Severity: **S0** blocks a task, money or legal · **S1** WCAG AA failure or measurable conversion/trust loss · **S2** annoyance with workaround · **S3** polish.

---

## 1. Executive scorecard

| Area | Score /5 | Top issue | Sev |
|---|---|---|---|
| A. Visual system | 4 | Seven category tiles render blank art (no `-card` asset registered) on the desktop bento and `/services` grid; 10px store-badge text below the 11px floor | S2 |
| B. Hierarchy & layout | 3 | Chef on Demand placed three times on desktop home (banner, first grid tile, trending); `/services` shows three search boxes in one viewport | S2 |
| C. Interaction | 3 | Help topic cards are `div onClick` (not keyboard-operable); reschedule modal is a hand-rolled div with no focus trap | S1 |
| D. Booking conversion | 2 | On mobile the service-detail "Book now" bar links to `/browse?category=…`, not `/book/[id]`; login wall sits on `/cart` before step 1 | S0 |
| E. Trust | 3 | Success page says "Payment received" from `payment_method`, not payment status; "Vetted" badge shown regardless of KYC; policy pages contradict the app on reschedule | S0 |
| F. Content | 3 | Same label → two routes ("Browse all services", "All services", "Book now"); five different support SLAs across public pages | S2 |
| G. Navigation IA | 3 | Services vs Browse overlap unexplained; `/chat` is a pure redirect duplicated in nav; `/saved` orphan | S2 |
| H. Accessibility | 3 | Address radios have no `name`; day chips colour-only selected state; login errors not announced; star input has no group semantics | S1 |
| I. Responsive / mobile | 3 | Chef sticky CTA (`bottom-0`) paints over the tab bar — measured 749–844 vs tabs 791–844; global "Book" bar on `/browse` links back to `/services` | S1 |
| J. States | 3 | `/coming-soon` promises "Leave your details" with no form; message send failures silent on closed threads; no offline fallback | S1 |
| K. Performance perception | 4 | All images lazy, next/font, skeletons everywhere; desktop hero `<Image>` lacks `priority` (LCP candidate); desktop home is 7,153px tall | S2 |
| L. Consistency | 3 | Four badge vocabularies (Popular / Most booked / Popular Choice / Premium); three price formats (`£10`, `£10+`, `£10.00`); four duration formats | S2 |

**Overall: 3.2 / 5.** Design system and states are strong; the losses are concentrated in the mobile funnel hand-off (detail → book), honesty of price/policy copy, and a handful of a11y semantics that the existing primitives already solve but are bypassed.

---

## 2. Route inventory (customer app)

| Path | Purpose | Auth | Main CTA |
|---|---|---|---|
| `/` | Home (desktop tree / mobile tree by UA) | No | "Check" (postcode) · "Browse services" |
| `/services` | Category grid + client filter + most-booked rail | No | "Browse all services" → `/browse` |
| `/services/[category]` | Subcategory tiles (no prices) | No | none on page; mobile bar "Browse services" → `/browse?category=` |
| `/services/[category]/[subcategory]` | SKU list, add-to-cart, filters, FAQ | No | "Add service" → "Continue booking" |
| `/services/[category]/[subcategory]/[service]` | SKU detail | No | "Book now" → `/book/[id]` (desktop only) |
| `/services/chef-on-demand` | Quote-based landing | No | "Request Callback — Free" (sticky) |
| `/services/chef-on-demand/book` | Chef enquiry form | No (POST 401s) | "Submit Request" |
| `/browse` | Flat SKU grid, filters, `?q=` `?category=` | No | whole-card link; "Show 24 more" |
| `/providers/[id]` | Provider trust page | No | none (deliberate) |
| `/cart` | Selection + add-ons | **Yes** | "Checkout" |
| `/book/[serviceId]` | Address → Date & time → Confirm & pay | **Yes** | "Next" → "Confirm booking £X" → "Pay £X" |
| `/book/success?id=` | Confirmation | Yes | "Track booking" |
| `/bookings` | Active / Completed / Closed | Yes | "Find a service" (empty) |
| `/bookings/[id]` | Detail, live track, chat, cancel/reschedule | Yes | "Cancel booking" / "Confirm cash" / "Rate" |
| `/bookings/[id]/rate` | Review + tip | Yes | "Submit review" |
| `/bookings/chef/[id]` | Chef quote timeline | Yes | "Accept & Confirm" |
| `/chat` | Redirect → `/messages` | Yes | — |
| `/messages` | Inbox | Yes | "SEND" |
| `/notifications` | Feed | Yes | "Mark all read" |
| `/account` | Profile, addresses, credit, promos, referrals, GDPR | Yes | "Save" |
| `/referrals` | Code + share | Yes | "COPY CODE" |
| `/reviews` | Reviews written | Yes | "View bookings" (empty) |
| `/saved` | Active promo codes (h1 "Offers"; orphan route) | Yes | "Browse services" |
| `/login` | Phone OTP | No | "Send code" → "Verify and continue" |
| `/about`, `/help`, `/community`, `/coming-soon` | Marketing / support | No (help form gated) | "Submit Ticket" |
| `/terms` `/privacy` `/cookies` `/cookie-reference` `/refund` `/cancellation` `/shipping` `/disclaimer` `/accessibility` `/dpa` `/acceptable-use` `/security` `/responsible-disclosure` | Legal (all "Last updated 5 August 2026", real content) | No | — |
| `not-found` | 404 | — | "Back to home" · "Browse services" |

---

## 3. Design-system gaps

What the tokens cover well: colour (full ramps, AA-safe `-deep` variants, `--on-accent` rule), radius, elevation (`shadow-card`/`shadow-hero`), z-index scale, motion (`duration-fast/base`, `ease-out-soft`), `tap` 48px floor, `above-tabbar`/`safe-pb`.

| Gap | Evidence | Recommend |
|---|---|---|
| **No type scale tokens.** Every size is arbitrary: `text-[11px]`…`text-[64px]` in every file. | `hero.tsx:23,27,53`, `category-grid.tsx`, `service-card.tsx:35,38` | Add to preset `fontSize`: `2xs: 11px/16px`, `xs: 12px/16px`, `sm: 13px/18px`, `md: 15px/22px`, `display-sm: 30px/1.1`, `display: 36px/1.05`, `display-lg: 58px/1.04`. Codemod the top 8 literals. |
| **`tap` + `min-h-10/11` cancels the floor.** Tailwind emits `min-h-*` after `.tap`, so 40/44px wins. | `recommended-addons.tsx:94` (`tap min-h-10` → 40px), rating chips `min-h-10` | Lint rule / grep: never pair `tap` with a `min-h-*` below 12. Add `tap-sm` (44px) if a smaller floor is ever legitimate. |
| **Hex in data files.** | `why-us-reasons.ts:14,25,36,47` (`#D9A441`, `#51646E`, `#004E72`, `#6B8F6B`), `category-grid.tsx:17-18` | Badge colour should be a tone key (`'amber' \| 'muted' \| 'brand' \| 'success'`) resolved by `GradientCard`; or `rgb(var(--amber))`. |
| **Stripe element styles duplicate Ink/Muted.** | `book-flow.tsx:318,320`, `rating-prompt.tsx:56-57` | Read `getComputedStyle(document.documentElement).getPropertyValue('--ink')` once. |
| **Default category colour repeated three times.** | `[service]/page.tsx:46`, `lib/catalog.ts:81`, `subcategory-jump-menu.tsx:23` | `export const DEFAULT_CATEGORY_COLOR` in `lib/catalog.ts`. |
| **No compact money format.** `£10+`, `£10`, `£10.00` coexist. | `mobile-home.tsx:355`, `browse-client.tsx:85,102`, everywhere else | `penceCompact(n)` in `@urban-assist/utils` (drops `.00` for whole pounds). Rule: catalogue = compact, cart/checkout/receipt = full pence. |
| **No shared duration formatter.** `~2h`, `1.5 hrs`, `90 min`, `120 mins`. | `[service]/page.tsx:127`, `category-cart-sidebar.tsx:112`, `subcategory-client.tsx:59-63`, `book-flow.tsx` | Export `formatDuration` from utils; one output: `2 h`, `1 h 30`, `45 min`. |
| **Footer ships a second palette.** shadcn oklch neutrals scoped to `<footer>`. | `footer.tsx:19-30` | Acceptable as documented, but the 10px `Download on the` / `GET IT ON` text (`app-store-button.tsx`, `play-store-button.tsx`) breaks the 11px floor — and the badges are `href="#"`. Remove badges until apps exist. |
| **Badge component unused for editorial badges.** Grid/chef badges are inline spans with inline styles. | `category-grid.tsx:189,214-218,258-266` | Add `Badge tone="ink"` and `tone="accent-solid"` variants; delete inline style badges. |
| **Support SLA / hours not a constant.** | `cancellation:65`, `refund:87,128`, `help-client.tsx:197`, `accessibility:40`, `responsible-disclosure:67` | `SUPPORT_HOURS` + `SUPPORT_SLA` next to `CANCELLATION_POLICY` in `packages/utils/src/constants.ts`. |

---

## 4. Findings

Evidence paths are relative to repo root; `(d)` = `apps/customer/app/(dashboard)`.

### S0

**UA-01 · Mobile service detail has no route into the booking flow.**
Surface: `/services/[category]/[subcategory]/[service]` at ≤lg.
Evidence: `(d)/services/[category]/[subcategory]/[service]/page.tsx:207` — `<aside className="hidden lg:block …">` holds the only `/book/${service.id}` link (`:215`). The mobile bottom bar is `GlobalMobileCta`, and `lib/global-mobile-cta.ts:60-67` resolves a 4-segment path to `{ href: '/browse?category=cleaning', ctaLabel: 'Book now' }`. Live-verified: two "Book now" links in DOM, static one → `/book/47dd…`, fixed one → `/browse?category=cleaning`.
Impact: a phone user on the deepest page taps "Book now" and lands back on the browse grid. This is the primary funnel dead end.
Fix: in the page render `<StickyBookBar pricePence={service.minPricePence} href={`/book/${service.id}`} />` (component exists) and make `showsGlobalCta` return `false` when `parts.length >= 4`.
Accept: on 390px, tapping the bottom "Book now" on any service detail opens `/book/[id]` step 1; no second bar.

**UA-02 · Confirmation page asserts payment that may not have happened.**
Evidence: `(d)/book/success/page.tsx:36-41` — `isCard = payment_method === 'card'` → "Paid by card" / "Payment received". Page is server-rendered from `?id=`, refresh-safe.
Impact: a customer who abandoned the card step revisits and reads "Payment received" for an unpaid booking.
Fix: select `payments.status`; branch on `succeeded`; otherwise "Payment not completed" + "Pay now" → `/bookings/[id]`.
Accept: booking with `payments.status = requires_payment_method` never renders "Payment received".

**UA-03 · Provider's real phone number rendered in `/messages`, bypassing masked calling.**
Evidence: `(d)/messages/page.tsx:26` selects `provider…phone`; `messages-client.tsx:219-226, 341-348` render `tel:${selected.provider.phone}`. Booking detail correctly uses the bridge number (`bookings/[id]/page.tsx:227-230`).
Impact: defeats the shipped masked-calling feature and the contact window; PII exposure.
Fix: drop the column from the select; reuse the bridge link gated by `isContactOpen(status)`.
Accept: no `tel:` in `/messages` DOM other than the bridge number.

### S1 — conversion

**UA-04 · Login wall before step 1.** `middleware.ts:27-29` protects `/cart` and `/book`. PRODUCT.md §2: authenticate "only at the point of commitment". Guest header even shows `CartLink` (`(d)/layout.tsx:61`) which lands on a login card. The POST already handles 401 → `/login?redirect=` with the draft in sessionStorage (`book-flow.tsx:386-392`). Fix: remove both prefixes from middleware and layout gating; keep the POST gate. Accept: guest can reach step 3 and is asked to sign in on "Confirm booking".

**UA-05 · Three contradictory price statements for one SKU.** `subcategory-client.tsx:562` "Fixed upfront price"; same row `:434` "From £45.00"; detail `[service]/page.tsx:130,209-212` "Typical price £30.00 - £120.00"; checkout charges `min_price_pence`. Fix: SKU rows and detail show `pence(minPricePence)` with no "From" and no range; keep "From" only on category/subcategory aggregates; hyphen → en dash where a range is legitimate. Accept: the number on the card equals the number on the sticky bar equals the pre-modifier total at checkout.

**UA-06 · "Book now" → different destinations; "Browse all services" → different routes.** `service-search.tsx:69` → `/services`; `catalog-client.tsx:60,104,201` → `/browse`; `global-mobile-cta.ts:100` "All services" → `/services` while `mobile-home.tsx:364` "All services" → `/browse`. Fix: "All services" = `/services`; "Browse every service" = `/browse`; search no-result link → `/browse?q=`.

**UA-07 · Global mobile bar on `/browse` and category pages is self-referential.** `global-mobile-cta.ts:70-102`: on `/browse` → "All services" → `/services`; on `/services/[cat]` → `/browse?category=`. Live: 73px bar + 80px spacer on every discovery page, no price. Fix: render the bar only where a price exists (SKU list, detail via UA-01); return `null` on `/browse`, `/services`, `/services/[cat]`.

**UA-08 · Mobile Pay button has no amount; card blurb says charged at wrong step.** `book-flow.tsx:1051` `'Pay card'` vs desktop `Pay ${pence(total)}` (`:984`); `:905` "Charged when you confirm." but the confirm button only creates the booking. Fix: same string both widths; "Charged on the next step".

**UA-09 · No way back once the booking row exists.** `book-flow.tsx:472,969` block `goBack` after `paymentSecret`; the row is created before the card form (`:406-409`); retry hits the dedupe index → "You already have an active booking…" (`booking-service.ts:290`). Fix: "Cancel this booking" on the card step; on 23505 show "Finish paying" → `/bookings/[id]`.

**UA-10 · Server error codes shown verbatim.** `book-flow.tsx:396-398` prints `j.error`; `api/bookings/route.ts:55` forwards `e.message` (`address_not_found`, `addon_category_mismatch`, Postgres text). Fix: route through `userFacingError()` (`packages/utils/src/user-error.ts:33`, already used by the chef form).

**UA-11 · Chef enquiry: guest fills 12 fields, POST 401s, draft lost.** `chef-on-demand/book/book-form.tsx:155-157` → `router.push('/login')` with no `redirect` and no sessionStorage. Fix: mirror `book-flow` (draft + `?redirect=`).

**UA-12 · "Live availability appears during booking."** `category-cart-sidebar.tsx:148` contradicts `book-flow.tsx:728` "not live diary slots" and Honest-V1. Fix: "Pick a 2-hour window next".

### S1 — trust

**UA-13 · "Vetted" / "Identity reviewed" shown for every provider.** `provider-profile-client.tsx:124-131,188-191`; `kyc_status` is fetched (`providers/[id]/page.tsx:16`) and never read. Fix: gate on `kyc_status === 'approved'`.

**UA-14 · Policy pages contradict the product on rescheduling.** App offers "Reschedule" (`booking-detail.tsx:402,584-587`); `/cancellation:49-50` "We do not have an in-place reschedule"; `terms:92-93` and `help/faqs.ts:18` agree with the policy; hero (`hero.tsx:82`) and why-us (`why-us-reasons.ts:44-45`) promise "Reschedule free" / "Move or cancel your slot at no cost". Fix: pick the truth (the app has reschedule for `pending_match|unmatched`), rewrite the three policy sentences and the FAQ; keep the hero chip only if it is true for every status the customer can reach it in.

**UA-15 · Policy promises a "Report an issue" control that does not exist.** `refund/page.tsx:78`, `terms/page.tsx:105`. Booking detail only shows "Need help with this booking?" after completion (`booking-detail.tsx:740-746`). Fix: either add the control for `in_progress|completed` or rewrite the policy to "use Help & support → Booking issue".

**UA-16 · Detail sidebar over-claims.** `[service]/page.tsx:229-233` "Free cancellation & rescheduling", "no call-out fees" vs `CANCELLATION_POLICY` ("before your professional sets off"). Fix: render `CANCELLATION_POLICY` as `subcategory-client.tsx:565` does.

**UA-17 · `/coming-soon` promises a form that does not exist.** `app/coming-soon/page.tsx:23-27` "Leave your details and we'll notify you"; live DOM has 0 inputs, only a `mailto:`. Also reached on any postcode typo (`postcode-gate.tsx:41-44` sends every non-200 there). Fix: either add a one-field notify form (email/phone → `support` table) or change copy to "Email us and we'll tell you when we launch"; separate typo (inline "Check your postcode") from genuine out-of-area.

**UA-18 · Support "Attach evidence" never uploads.** `help/support-form.tsx:365-369` writes `evidence_url = 'https://storage.placeholder/evidence/<name>'`. Fix: hide the control until Storage upload exists.

**UA-19 · Five support SLAs on public pages.** "within 2 hours" (`cancellation:65`), "8am–8pm seven days" (`refund:87`), "reply within a day" (`help-client.tsx:197`), "2 business days" (`accessibility:40`), "3 business days" (`responsible-disclosure:67`). Fix: one constant, one sentence.

**UA-20 · No referral terms anywhere.** `/referrals`, `/account`, `/terms` never state what the friend gets, caps or expiry; share text is written from the wrong side (`account-client.tsx:553,563`, `referral-client.tsx:263-265`: "…**you** get £5 credit" sent to the friend). Fix: a "Referral terms" block + rewrite share copy from the recipient's perspective.

**UA-21 · Homepage reviews mix seed and fallback authors without masking.** Live: "Test U." and "Aniket K." beside fallback "Sarah M." etc. `lib/review-display.ts:8-11` returns "Test User" verbatim; homepage subtitle switches between "Every review here is from a completed booking." and "Reviews appear after completed bookings." (`testimonials.tsx:98-101`). Fix: mask to `First L.` always; never pad real reviews with fallback ones in the same rail — show 3 real or the fallback set, not both; purge seed reviews by "Test User" from the live project.

### S1 — accessibility

**UA-22 · Address radios are not a group.** `book-flow.tsx:666-672` `<input type="radio">` without `name` → arrow keys dead, each announced alone. Fix: `name="addressId"`.

**UA-23 · Day chips selected by colour only.** `book-flow.tsx:739-760` no `aria-pressed`; `isToday` computed and unused (`booking-slots.ts:66`). Fix: `aria-pressed={selected}` + visible "Today".

**UA-24 · Login errors silent; OTP has no autofill.** `app/login/login-form.tsx:215,235` `<p>` without `role="alert"`; phone input lacks `autoComplete="tel-national"`, OTP lacks `autoComplete="one-time-code"` + `inputMode="numeric"` (`:182-190, :224-232`). `Field` already wires `role="alert"`. Fix: use `Field error={…}`; add the attributes.

**UA-25 · Errors on the pay step not announced.** `book-flow.tsx:941,955` no `role="alert"`; the step-level one (`:962`) has it. Fix: `role="alert"` + move focus.

**UA-26 · Reschedule modal is a bare div.** `bookings/[id]/booking-detail.tsx:782-810` `fixed inset-0 z-modal`: no `role="dialog"`, focus trap, Esc, or return focus — while cancel uses `BottomSheet` (`overlay.tsx:172`). Fix: `<Dialog open title="Reschedule booking">`.

**UA-27 · Star input has no group semantics.** `packages/ui/src/rating.tsx:239-262` five buttons, no `aria-checked`/`radiogroup`. Fix: `role="radiogroup"` + `role="radio" aria-checked`.

**UA-28 · Help topic cards not keyboard-operable.** `(d)/help/help-client.tsx:107-160` `<Card onClick>`; live DOM: 5 `cursor-pointer` divs. WCAG 2.1.1. Fix: render `<Link>`/`<button>`.

**UA-29 · `/help` sign-in link uses the wrong param.** `help-client.tsx:220` `?redirectTo=` but the form reads `redirect` (`login-form.tsx:62`). User returns to `/`.

**UA-30 · Account notification preferences unreachable on mobile.** `account-client.tsx:750-765` mobile views omit `notifications`; `renderNotifications` desktop-only (`:718`). Fix: add the row.

**UA-31 · Message send failures are silent and the composer shows on closed threads.** `messages-client.tsx:120-130` ignores `res.ok`; inbox includes `completed` (`messages/page.tsx:28`) where `isContactOpen` is false. Fix: gate composer on `isContactOpen`, `toast.error` on failure.

**UA-32 · Chef sticky CTA paints over the tab bar.** `chef-on-demand/page.tsx:300` `fixed inset-x-0 bottom-0`. Live 390px: CTA 749–844, tab bar 791–844 (z 45 vs 40) — tab bar hidden. Hero CTA is `hidden sm:inline-flex` (`:158`), so the sticky one is the only mobile CTA. Fix: `above-tabbar` utility + `pb-40` on the wrapper.

**UA-33 · `/providers/[id]` has no h1 below lg.** Desktop h1 inside `hidden lg:grid` (`provider-profile-client.tsx:108`); mobile tree uses h2 (`:182`). Both trees ship in DOM. Fix: one tree, one h1.

**UA-34 · Nested `<main>` in three route error boundaries.** `account/error.tsx`, `bookings/error.tsx:154`, `messages/error.tsx:56` render `<main>` inside AppShell's `<main id="main-content">`. Fix: `<section>`.

### S2

**UA-35 · Chef on Demand appears three times on desktop home.** `(d)/page.tsx:140-141` `<ChefBanner/>` then `<CategoryGrid>` whose first tile is chef (`category-grid.tsx:184-200`), both "Premium"; trending rail also carries "Private Chef on Demand" (`homepage-data.ts` FALLBACK_TRENDING t1). Fix: keep the banner, drop the grid tile, exclude `chef-on-demand` from trending.

**UA-36 · Seven category tiles render blank art.** Live desktop bento and `/services`: Appliance repair, Carpentry, Pest Control, Locksmith, Air Conditioning, Roofing, Moving Services have no `<slug>-card.webp` registered in `packages/ui/src/service-media.ts` → `ServiceImage` falls to icon-on-tile / stripe, rendering as white boxes. "Most booked near you" on `/services` shows one card with a blank image. Fix: register card art (or 4:3 crops of existing icons) for the seven slugs; until then render the `type: 'standard'` tile without the image slot (text + price only) so the row reads as a set.

**UA-37 · `/services` shows three search affordances in one viewport.** Sticky header band (`site-header.tsx:169-176`), hero search that only filters categories (`catalog-client.tsx:189-195`), global bar "Search every service" → `/browse`. Fix: drop the hero search on mobile (band is 60px above it); on desktop make Enter → `/browse?q=`.

**UA-38 · Header search: static taxonomy, no combobox.** `service-search.tsx:9` uses `getAllServicesFlat()` (constant) while every page reads the DB tree; dropdown lacks `role="combobox"`, `aria-expanded`, Esc/outside-click, arrow keys (`:74-91`); `aria-label="Search services and providers"` — providers are not searched. Fix: add listbox semantics.

> **Correction (2026-09-05).** The data half of this finding had the direction wrong. `scripts/seed-service-skus.mjs` generates the DB catalogue *from* `services-data.ts`, so the TS array is the source of truth and `service_skus` is the derived copy — feeding search "the DB flat list" would have pointed it at the copy. Measured at the time of writing: 14 categories, 48 subcategories, 146 services, and **zero drift in either direction** against the live project. The real risk is procedural (edit the TS, forget to run the script), and it cannot be covered by a `*.db.test.ts` because the local stack seeds one placeholder SKU rather than the catalogue. Guarded instead by `node scripts/seed-service-skus.mjs --check` (reports missing / inactive / orphaned / renamed SKUs, exits 1 on drift) plus `apps/customer/lib/services-data.test.ts` for the authoring mistakes a drift check would happily push. Combobox semantics shipped in #116.

**UA-39 · Badge vocabulary is four systems.** "Popular" (data `isPopular`, `service-card.tsx:49-54`), "Most booked" mapped from `isPopular` + three hard-coded slugs (`subcategory-client.tsx:66-68`), "Popular Choice" hard-coded on the gardening wide tile (`category-grid.tsx:263`), "Premium" = chef positioning (`chef-banner.tsx:26`) *and* a price-≥-median chip (`subcategory-client.tsx:55,108`). Home refuses "Most booked" until data backs it (`category-grid.tsx:183` comment). Fix: `Popular` (editorial, data-driven), `Premium` (chef only), rename the chip "Higher price"; delete "Popular Choice" and the slug map.

**UA-40 · Three currency formats.** `£10+` (`mobile-home.tsx:355`), `£10` (`browse-client.tsx:85,102`), `£10.00` elsewhere; `£30.00 - £120.00` with hyphen. See §3 `penceCompact`.

**UA-41 · Breadcrumb on detail is a div with literal `>`, 24px targets, and a duplicated crumb.** `[service]/page.tsx:88-105`; live: "Home cleaning > Home Cleaning" (category and subcategory share a name); links 24px tall, back link 20px. Fix: copy `[category]/page.tsx:53-67` (`nav aria-label="Breadcrumb"`, `ol`, `aria-current`), `tap`, and collapse identical adjacent crumbs.

**UA-42 · Subcategory tiles show no price.** `[category]/page.tsx:139-160` name + count only; the category tile above said "From £10.00". Fix: `From {pence(min of sub.services)}`.

**UA-43 · Trending rail cards link to the category, not the service.** `featured-services.tsx:80` `href=/services/${s.categorySlug}`. Fix: pass `subcategorySlug`/`slug` through `HomepageService`.

**UA-44 · Browse error copy is stale.** `browse/error.tsx:24-25` "We hit a problem filtering providers." — page lists services. **`/browse?category=` cannot be cleared** (`browse-client.tsx:72-76,145-150`). Fix: copy + an "× Home cleaning" chip → `/browse`.

**UA-45 · Postcode: header value never pre-fills the address form; typo handling.** `address-form.tsx:24` starts empty though `ua_location` exists; premature "Enter a valid UK postcode" on first keystroke (`:230-234`) unlinked to the input; gate accepts ≥3 chars then 404s. Fix: pre-fill from `localStorage.ua_location`, validate on blur with `UK_POSTCODE_RE`, wire `aria-describedby`.

**UA-46 · Templated FAQ is wrong for non-recurring categories and emitted as JSON-LD.** `[subcategory]/page.tsx:61-84,105-113` — "How often should I book emergency plumbing?" answered with "weekly or fortnightly". Fix: gate the frequency FAQ on `cleaning|gardening`.

**UA-47 · `unmatched` pill: reassuring label in alarm colour.** `status-pill.tsx:18-19` → "Finding a professional" with `danger` tone. Fix: `accent` tone when the label is overridden.

**UA-48 · Receipt prints the raw payment enum.** `booking-detail.tsx:623-625` `{payment?.status}` → `requires_payment_method`. Fix: label map.

**UA-49 · Cash confirm has no feedback and no confirm step.** `booking-detail.tsx:265-272,630,764`. Fix: `BottomSheet` confirm + toast + `router.refresh()` (also replace the three `window.location.reload()` at `:366,393,421`).

**UA-50 · Cart icon has no state; empty-cart CTA goes to `/`.** `cart-link.tsx:10-18` static `aria-label="Cart"`, colour-only dot; `cart/page.tsx:80` → `/`. Fix: `aria-label={cart ? 'Cart, 1 service selected' : 'Cart, empty'}`; CTA → `/services`.

**UA-51 · Booking wizard keeps the search band and full footer.** Live `/book/[id]` at 390px: sticky search (60px) stays pinned over a 3-step checkout; footer with store badges follows the sticky total bar. Fix: `hideSearch` on `/book/*`; footer `variant="minimal"` (legal line only) on funnel routes.

**UA-52 · `MobileBookingSummary` double-insets on notched phones.** `mobile-booking-summary.tsx:24` `bottom-[var(--tabbar-clearance)]` + `safeArea` default true, while `--tabbar-clearance` is bare `3.5rem` and the tab bar adds the inset itself. Fix: `bottomClassName="above-tabbar" safeArea={false}` (as `global-mobile-cta.tsx:40-41`).

**UA-53 · Footer: social + store badges are `href="#"`; Legal column is 12 links.** `footer.tsx:88-93,227-228`. Fix: remove socials/badges until real; Legal → "Policies" with 5 primary links + "All policies" page.

**UA-54 · Page titles default on funnel and account routes.** Live `<title>` = "Urban Assist — Home Services in the UK" on `/book/[id]`, `/cart`, `/bookings`, 404. Fix: `metadata.title` per route.

**UA-55 · No offline fallback.** `public/sw.js:52-57` caches hashed assets only; no offline page, no `online/offline` listener. Fix: precache `/offline` + `navigator.onLine` toast.

**UA-56 · Careers dead end; DPA solicitor note visible; cookie reference lists `ua_cart_v4`.** `about/page.tsx:135-140` → `/coming-soon`; `dpa/page.tsx:219-224`; `cookie-reference:99` (cart key is `ua_cart_v5`).

**UA-57 · Referee PII on `/referrals`.** `referrals/page.tsx:214,221` join `friend:profiles(full_name,email)`, rendered at `referral-client.tsx:400-401`. Fix: first name + initial only.

**UA-58 · Deletion copy differs three ways.** `account-client.tsx:307` vs `:637` vs `privacy/page.tsx:145`. Fix: one sentence from the code's actual behaviour.

**UA-59 · Hero desktop image not `priority`.** `hero.tsx:69-76` — the 340×425 card is the largest above-fold element and loads lazily by `next/image` default. Fix: `priority` on the first image only.

**UA-60 · Toast: dismiss `p-1` (no `tap`), 4.5s auto-dismiss on action toasts.** `packages/ui/src/toast.tsx:53,62,112-117`. WCAG 2.2.1. Fix: `tap`; persist toasts with an action.

### S3

Arbitrary text sizes everywhere (see §3) · `finalize/finalized` US spelling (`chef-booking-client.tsx:131`, `book-form.tsx:291`) · all-caps literals "SEND", "COPIED!", "COPY CODE", "FILTERS", "% OFF" vs footer's own sentence-case rule (`footer.tsx:43-45`) · `Link` wrapping `Button` (`success/page.tsx:108-123`, `cart/page.tsx:80-82`, `bookings/page.tsx:87`) · dead components `subcategory-block.tsx`, `subcategory-jump-menu.tsx`, `location-bar.tsx` (zero importers) · skeleton drift on `[subcategory]/loading.tsx:53-58` and `[service]/loading.tsx:179-187` (draw sections the pages no longer have) · `book/loading.tsx:14` draws 4 steps for a 3-step strip · `MAP PREVIEW Lat/Lng` dev text in `address-form.tsx:250-255` · `saved/page.tsx` h1 "Offers" on `/saved` · "(12 Reviews)" vs "12 reviews" · rating `toFixed(2)` vs `toFixed(1)` · "Most booked near you" with no location input (`catalog-client.tsx:309`) · empty `<p>` slot when `description` is `''` (`service-card.tsx:38`) · desktop home 7,153px (six full sections after the grid) — consider collapsing How-it-works + Why-us into one band.

---

## 5. Priority roadmap

**P0 — this week (conversion, a11y, trust)**
1. UA-01 sticky `StickyBookBar` on service detail; kill the global bar on 4-segment paths. *(1 file + 1 helper)*
2. UA-02 success page branches on `payments.status`.
3. UA-03 drop provider phone from `/messages`; bridge number only.
4. UA-04 un-gate `/cart` + `/book` in middleware and layout.
5. UA-32 chef CTA `above-tabbar`.
6. UA-14/15/16 policy ↔ product truth pass (reschedule, "Report an issue", detail sidebar claims, hero "Reschedule free").
7. UA-22/23/24/25/27/28 a11y semantics batch (radio `name`, `aria-pressed`, `role="alert"`, radiogroup, help cards as links) — all mechanical.
8. UA-13 gate "Vetted" on `kyc_status`.
9. UA-17 `/coming-soon` copy or form; UA-18 hide fake evidence upload.
10. UA-05 one price per SKU (drop "From"/range on SKU rows and detail).

**P1 — polish (next sprint)**
UA-06/07 label→route map + global bar only where a price exists · UA-08/09/10 pay-step copy, cancel-on-card-step, `userFacingError` · UA-19 `SUPPORT_SLA` constant · UA-20 referral terms + share copy · UA-21 review masking + no mixed rails · UA-35 chef ×3 → ×1 · UA-36 seven blank tiles · UA-37/38 search consolidation + combobox · UA-39/40 badge + money formats · UA-41/42/43 breadcrumb, subcategory prices, trending deep links · UA-47/48/49 status/receipt/cash feedback · UA-51/52 funnel chrome + safe-area · UA-53 footer hrefs · UA-54 titles · UA-31 messages gating.

**P2 — delight**
Confirmation "what next" (add-to-calendar `.ics`, chat link, expected match time) · offline page + toast (UA-55) · Stripe skeleton + live card validation · "Today" cue on the date strip · home length: merge How-it-works into Why-us band · type-scale tokens codemod · duration/money formatters.

---

## 6. Component checklist

| Component | State | Evidence | Fix |
|---|---|---|---|
| **Header** (`site-header.tsx`) | Good: 44px targets, `aria-current`, Esc returns focus on postcode dialog. Gap: desktop nav links 27px tall; Services/Browse unexplained pair | `:148-160` | `py-2` on links; rename Browse → "All services" or drop |
| **Search** (`service-search.tsx`) | Static data, no combobox, wrong no-result route, label mentions providers | `:9,:59,:69,:74-91` | DB flat list, listbox roles, `/browse?q=` |
| **Postcode** (`postcode-gate.tsx`) | Hero variant: `MapPin` lacks `aria-hidden` (`:112`), error `<p>` no `role="alert"` (`:135`), typo → coming-soon | `:31,:41-44` | `UK_POSTCODE_RE`, inline typo error, `role="alert"` |
| **ServiceCard** (`service-card.tsx`) | Title + description `line-clamp-1` at 390px ("Regular House…"); empty `<p>` when no description; no CTA verb (whole card link) | `:35,:38` | `line-clamp-2` title; conditional description |
| **Price** | `pence()` = `£45.00` everywhere via Intl ✓; catalogue mixes `£10`, `£10+`, `£10.00`; "From" on fixed SKUs | §3 | `penceCompact`; drop "From" on SKU rows |
| **Badge** (`primitives.tsx` Badge) | Tones AA-safe ✓; editorial badges bypass it with inline styles | `category-grid.tsx:189,214`, `chef-banner.tsx:26` | add `ink`/`accent-solid` tones; one vocabulary (UA-39) |
| **BookingStepper** (`book-flow.tsx:573-594`) | `ol` + `aria-current="step"` ✓; done steps tick-only; step not in URL | `:590-594` | sr-only "completed"; `?step=` |
| **Review** (`testimonials.tsx`, `review-avatar.tsx`) | Stars `role="img"` ✓; marquee reduced-motion ✓; seed names unmasked; mixed real/fallback | UA-21 | mask; no mixing |
| **Footer** (`footer.tsx`) | Second palette scoped ✓; 6 `href="#"`; 12-link Legal; 10px badge text | `:88-93,:227-228` | remove dead links; Policies page |
| **Auth** (`login-form.tsx`) | Cooldown, digits-only ✓; no `role="alert"`, no OTP autofill, sub-44px secondary buttons, no `<main>` | UA-24 | `Field`, attributes, `tap`, landmark |
| **Chat** (`messages-client.tsx`) | Empty state ✓; silent failures, real phone, mobile takeover not a dialog, desktop composer unlabelled | UA-03/31 | gate + toast + `Dialog` |
| **Cart** (`cart-link.tsx`, `cart/page.tsx`) | Drift notice + undo toast ✓; icon stateless; login-walled; CTA → `/` | UA-04/50 | aria state; un-gate; `/services` |

---

## 7. Copy deck (current → proposed)

| Where | Current | Proposed |
|---|---|---|
| `global-mobile-cta.ts:63,66` | "Book now" (→ browse) | Remove; detail page gets real "Book now" |
| `global-mobile-cta.ts:97-101` | "URBAN ASSIST / Book trusted home help / All services" | (bar removed on `/browse`) |
| `service-search.tsx:69` | "Browse all services" → `/services` | "See all services" → `/browse?q=` |
| `mobile-home.tsx:364` | "All services" → `/browse` | "Browse every service" |
| `subcategory-client.tsx:562` | "Fixed upfront price" | "Fixed price — what you see is what you pay" (only if "From" removed) |
| `[service]/page.tsx:209` | "Typical price £30.00 - £120.00" | "Price £30.00" |
| `[service]/page.tsx:233` | "Free cancellation & rescheduling" | `CANCELLATION_POLICY` |
| `hero.tsx:82` / `why-us-reasons.ts:44` | "Reschedule free" / "Move or cancel your slot at no cost." | "Free to cancel before your pro sets off" |
| `cancellation/page.tsx:49` | "We do not have an in-place reschedule…" | "You can reschedule in the app while your booking is still being matched." |
| `refund/page.tsx:78` | "choose Cancel or Report an issue" | "choose Cancel, or raise it from Help & support → Booking issue" |
| `category-cart-sidebar.tsx:148` | "Live availability appears during booking." | "Pick a 2-hour window next." |
| `book-flow.tsx:905` | "Charged when you confirm." | "Charged on the next step, after you enter your card." |
| `book-flow.tsx:1051` | "Pay card" | "Pay £30.00" |
| `success/page.tsx:40` | "Payment received…" (always for card) | "Payment received" only on `succeeded`; else "Payment not completed — Pay now" |
| `success/page.tsx:75` | "7 Sept 2026, 10:00" | "Sun 7 Sept, 10:00–12:00" (`formatSlotSummary`) |
| `coming-soon/page.tsx:23-27` | "Leave your details and we'll notify you…" | "We don't cover ZZ99 1AA yet. Email support@urbanassist.co.uk and we'll tell you when we do." |
| `postcode-gate.tsx:32` | "Please enter a valid postcode." | "Enter a full UK postcode, e.g. SW1A 1AA" |
| `browse/error.tsx:24` | "We hit a problem filtering providers." | "We hit a problem loading services." |
| `subcategory-client.tsx:66` | "Most booked" (from `isPopular`) | "Popular" |
| `category-grid.tsx:263` | "Popular Choice" | (remove) |
| `subcategory-client.tsx:55` | chip "Premium" | "Higher price" |
| `catalog-client.tsx:309` | "Most booked near you" | "Most booked" |
| `provider-profile-client.tsx:51` | "No reviews yet — be the first to book." | "No reviews yet." |
| `chef-on-demand/page.tsx:141` | "Cooks in YOUR kitchen" | "Cooks in your kitchen" |
| `chef-on-demand/page.tsx:161,293,307` | "Request Free Callback" / "Request Callback — Free" | "Request a free callback" |
| `book-form.tsx:291`, `chef-booking-client.tsx:131` | "finalize" / "finalized" | "finalise" / "finalised" |
| `book/error.tsx:12` | "Nothing you have booked or been paid is affected." | "Nothing you have booked or paid is affected." |
| `account-client.tsx:553` (share text) | "Give a friend your code - when their first booking completes, you get £5 credit" | "Use my code {CODE} for £5 off your first Urban Assist booking." |
| `messages-client.tsx` | "SEND" / "COPIED!" | "Send" / "Copied" |
| `referral-client.tsx:334,353,361` | "COPY CODE" / "SHARE WITH FRIENDS" / "TWITTER" | "Copy code" / "Share" / "X" |
| `login/page.tsx:34` | "Welcome back" | "Sign in or create your account" |
| `help-client.tsx:197` etc. | five SLA strings | "We reply within one working day (8am–8pm, seven days)" |
| `[category]/page.tsx:168-171` | "Choose a service to get started / Select a package above…" | "Pick a type above to see prices." |
| `address-form.tsx:230` | "Enter a valid UK postcode…" (on first keystroke) | same text, shown on blur/Find only |

---

## 8. Positive findings (keep)

Token system with AA-verified `-deep` variants and the Ink-on-Ember rule holds live (0 contrast failures on desktop home in this run). Every image lazy except where it should not be. 49 `loading.tsx` skeletons with `role="status"`. `Field` auto-wires `aria-describedby`/`aria-invalid`/`role="alert"`. Native `<dialog>` overlay with trap and return focus. `ErrorState` distinct from `EmptyState`. Skip link, landmarks, `aria-current` on nav, Esc-returns-focus on the postcode popover. Reduced-motion clamp including delays; marquee degrades to a manual snap row. `/browse` is now paginated (24 + "Show 24 more") — the 18,489px page from the August audit is fixed. Cart drift notice + Undo toast. Booking draft survives refresh and login.

---

## Status — 2026-09-05 polish pass (branch `polish/customer-audit-2026-09-05`)

**Fixed and live-verified** (chrome-devtools, 390px iPhone UA + 1440 desktop): UA-01…UA-60 except the items below. Every S0 and S1 closed: mobile detail sticky "Book now" → `/book/[id]` above the tab bar; success page keyed on `payments.status`; provider phone gone from `/messages`; `/cart` + `/book` open to guests (`/bookings` still 307); chef CTA clears the tab bar (693–788 vs 791); hero + why-us say "Free cancellation"; policy pages, FAQ and detail sidebar now agree with the app; "Vetted" gated on `kyc_status`; `/coming-soon` promises only email; evidence upload removed; login/OTP/rating/address/day-chip semantics; nested `<main>`s; global mobile bar removed from `/browse`, `/services`, `/services/[cat]`; blank category tiles render as text tiles; footer dead links + store badges removed, Legal → Policies; Chef ×3 → ×1; masks on review authors and referees; referral terms + recipient-voice share copy; notifications reachable on mobile; `/offline` page + SW navigation fallback; per-route titles; `penceCompact` / `formatDuration` helpers with tests.

**Deliberately not done**
- UA-38 — combobox semantics shipped; the "wire search to the DB" half was withdrawn as wrong (see the correction under UA-38: the TS taxonomy is the source, the DB is the copy). Drift is now guarded by `seed-service-skus.mjs --check` and a taxonomy invariants test.
- §3 type-scale tokens codemod — no user-visible change; separate PR.
- Home page length (7,153 → 6,839px after the chef tile removal) — structural, needs a product call.
- Dead seed review "Test User" is data, not code: masked to "Test U."; purge from the live project separately.

Verification: `pnpm exec tsc --noEmit` clean, `next lint` warnings only (pre-existing `any`/`<img>`), `vitest run apps/customer packages/ui packages/utils` 212 passed / 1 skipped.

---

## Re-score (5/5 programme, PR1–PR7) — placeholder for review

Claude fills this during review: new A–L table, each row citing its gate (rule/test/job). A 5 requires the gate to exist, sit at its final threshold, and be green on `main`.

---

## Re-score — 2026-09-06, after the 5/5 programme (PR #120, `feat/impeccable-5of5-pr1-pr7`)

Scored from gates that are green in CI on the branch (run 7 of the `a11y-perf` job: Playwright quality spec 40 passed / 2 visible skips at iPhone 13 + 1440; Lighthouse 3 runs × 5 URLs × 2 presets, pinned Chromium), not from opinion. A 5 requires the gate to exist, sit at its final threshold, and be green.

| Area | Was | Now | Gate that proves it |
|---|---|---|---|
| A Visual system | 4 | **5** | `design-lint` `arbitraryTextSize` / `rawHex` / `whiteOnInk` = 0; type-scale tokens in `tailwind-preset.cjs` (414 literals replaced, 3 intentional 1–2px deltas listed in the PR) |
| B Hierarchy & layout | 3 | **5** | `quality.spec.ts` height budgets green in CI: home ≤ 5,500px desktop, ≤ 5,000px mobile; promo carousel gone, How-it-works folded into Why-us on both trees |
| C Interaction | 3 | **4 → 5 pending one secret** | Slot radiogroups with roving focus, `?step=` + `popstate`, focus-to-`#main-content` after navigation (asserted in CI), Stripe `ready`/`change` + skeleton, quote in-flight lock, `LinkButton`, `tapWithSmallMinH` = 0. The card-step test is a *visible skip* until `STRIPE_SECRET_KEY` exists as a repo secret; the spec refuses non-local databases, so it cannot be proven from a laptop |
| D Booking conversion | 3 | **5** | Guest E2E green on the preview; `is_postcode_covered(postcode, category)` + 5-test DB suite green; `ZZ99 9ZZ → /coming-soon` asserted; confirmation carries calendar / message / policy. Gate default off — live coverage is 2 patterns on one provider |
| E Trust | 4 | **5** | "Vetted" gated on `kyc_status`; policy pages equal the product; 0 test-account reviews live; referral terms; `/accessibility` claim now true; provider count = `rating_count` |
| F Content | 4 | **5** | `capsLiteral` = 0; one `SUPPORT_SLA`; labels map one-to-one to routes |
| G Navigation IA | 3 | **5** | "All services" label; `/chat` and `/saved` deleted; one five-item tab bar |
| H Accessibility | 3 | **5** | axe, all impacts, **0 violations on 21 routes × 2 contexts** in CI; Lighthouse accessibility **1.0 on all 10** (url × preset); rails keyboard-scrollable; result counts live; heading order and logo alt fixed site-wide |
| I Responsive | 4 | **4** | Overflow / WCAG 2.5.8 targets / stuck-sticky overlap swept at 390 and 1440 in CI; tab-bar height is the clearance variable by construction. 320 / 768 / 1024 are not in the matrix (only the August verdict table). Next: add those two contexts — cheap |
| J States | 4 | **5** | Typo / not-covered / covered postcode states; `/offline` + service-worker fallback; notifications resolve for a null user; promo busy state; add-on cap toast |
| K Performance | 4 | **4** | Desktop performance medians 0.95–0.98 and best-practices 0.96 on all five URLs → `error ≥ 0.9`; CLS **0** on all 10. Mobile medians 0.62–0.71 (LCP 5.3–6.6 s, TBT 335–589 ms under Lighthouse throttling) → `error ≥ 0.55` as a regression floor; 0.9 is recorded, not asserted. Shared first-load JS 1.2 MB → 184 kB. Reaching 5 is product work: hero image weight and above-the-fold JS on mobile |
| L Consistency | 4 | **5** | 12 `design-lint` rules at their floors; `penceCompact`, `formatDuration`, `formatRating` are the only formatters |

**Overall: 3.2 → 4.75** (57 / 60). Three areas are honestly not 5: C waits on a repo secret, I needs two more viewport contexts in the matrix, K needs mobile performance work that a threshold cannot fake.

### Why CI was red six times before it was green (all harness, none product)

1. Mobile Playwright project launched **WebKit** (the `iPhone 13` descriptor's default) while CI installs Chromium only. 2. The Sentry PII test's 4-digit needle matched `"app_memory":130482176` — a latent flake — then matched its own fix's comment, because Sentry's `ContextLines` ships test source into the stack frame. 3. Lighthouse reports never reached the artifact (`upload-artifact` skips dot-directories). 4. **The CI database seeded one placeholder SKU**, so catalogue routes rendered the 404 EmptyState and Lighthouse scored that page — the "CLS 0.248 on the detail route" was a footer under a not-found card. Fixed by seeding the TS taxonomy into the local stack with the same script the remote uses. 5. `lighthouserc.mobile.json` used `preset: "perf"`, Lighthouse's performance-only preset, so accessibility never ran on mobile. 6. The pinned Chromium FATALs without `--no-sandbox` under the runner's AppArmor userns restriction; Playwright passes that flag by default, LHCI does not. Root cause of the cluster: the gate was enumerated (`--list`) but never executed against a server before landing. The only two product defects in the sequence were the footer heading level and the duplicated logo name, both real on every route.
