---
target: the desktop homepage (Urban Assist)
total_score: 30
max_score: 36
na_heuristics: 10
p0_count: 0
p1_count: 3
timestamp: 2026-08-20T07-14-41Z
slug: apps-customer-app-dashboard-page-tsx
---
# Urban Assist — Desktop Homepage — Impeccable Critique

**Method: dual-agent (A: ses_fe1fde699ffePM5r2p0HyL0ZFU · B: ses_fe202991bffeJVca3bcxUtQ7rU)**
**Target:** `apps/customer/app/(dashboard)/page.tsx` (live at http://localhost:3000)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 4 | Gate spinner, copied-tick, active dot, active nav border all present |
| 2 | Match System / Real World | 4 | "phone-tag", "sorted.", UK postcode, "flat" — native language |
| 3 | User Control and Freedom | 3 | Escape + outside-click close location dialog; carousel arrows/dots; no recovery on out-of-area dead-end |
| 4 | Consistency and Standards | 3 | Same label "Popular" in three badge colors; CTA verbs vary across sections |
| 5 | Error Prevention | 3 | Postcode validation + tap-to-copy code prevent errors; `noValidate` offloads to manual checks |
| 6 | Recognition Rather Than Recall | 3 | Persisted postcode chip reduces recall; hero still forces postcode recall on first visit |
| 7 | Flexibility and Efficiency | 3 | Header search + sticky header help; no keyboard/URL shortcuts for repeat users |
| 8 | Aesthetic and Minimalist Design | 3 | Tight palette and clean type; bento density + 4-color badges add noise |
| 9 | Error Recovery | 4 | Inline errors everywhere; hero error lacks `role="alert"` (compact variant has it) |
| 10 | Help and Documentation | n/a | Landing/persuade surface — conversion goal, not task-completion; Help Centre lives in footer |
| **Total** | | **30/36** | **83% → Strong** |

## Design Specificity Verdict

**LLM assessment (A):** Authored for Urban Assist — with a conventional skeleton. The H1 voice ("Home services, **sorted.**", "Book without the phone-tag", "The boring stuff, guaranteed"), the UK-specific PostcodeGate hero pattern, the honest-data discipline (JSON-LD gated on `reviewsAreReal`, no fabricated pros, promo slides self-degrade when no live code exists), the floating "From £15.00" price card with amber star, and the hand-drawn amber underline under "sorted." are genuinely bespoke. The interchangeable 30%: the bento category grid, trending-services 4-col grid, "Vetted, rated, reviewed" carousel slides, and the 4-item WhyUs trust row are the exact anatomy of every TaskRabbit/Handy/Airtasker clone — differentiated by craft and copy, not structure.

**Deterministic scan (B):** Detector ran in **degraded mode** (missing htmlparser2/css-select/css-tree/domutils → regex fallback, so findings are an *undercount*, not clean). Two warnings: `border-accent-on-rounded` (border-b-2, likely the nav active border — minor) and `flat-type-hierarchy` (12/14/18/20px steps; 12→14 at 1.17:1 and 18→20 at 1.11:1 below the 1.25:1 target).

**Browser evidence (B):** No user-visible overlay was injected (detector browser module not usable in this environment); all live evidence was gathered via `getComputedStyle`. The stale external audit's hex claims are refuted by the live computed styles — see the false-positive list below.

## Overall Impression

An unusually well-engineered, honestly-voiced homepage whose craft discipline (contrast math, data integrity, state coverage) is above marketplace standard. The drag is consistency — badge colors, CTA verbs, price phrasing, focus-visible gaps — plus two dead-end endings (out-of-area postcode, install prompt with no action). Everything fixable at token and copy level without structural change.

## What's Working

1. **Honest-data engineering as a design value.** JSON-LD gated on `reviewsAreReal`, no fabricated pros, promo slides that self-degrade when no live code exists, and "Every review here is from a completed booking." A credibility weapon most marketplaces throw away.
2. **Real contrast engineering, documented inline.** Badge-fill AA math (6.20:1 sage→success-deep, 6.98:1 amber→ink) at 11px; `ink/60` numeral floor for the 3:1 large-text rule; dark-ground amber swap in the footer.
3. **Authored micro-interactions with failsafes.** Hand-drawn SVG underline, floating hero price pill, `Reveal`'s SSR-visible paint + 3s backstop, `Image` fallback-chain probe.
4. **Sectioning is real.** 3 alternating tones (white / #F9F9F9 / #F1F3F4 surface-sunk bands) — the "white-on-white / zero sectioning" claim is false.

## Priority Issues

1. **[P1] Honest-V1 breach on the most trust-critical surface.** "Every review here is from a completed booking" (`testimonials.tsx:44-45`) renders even when the DB is empty and `FALLBACK_REVIEWS` (fabricated) are displayed. `reviewsAreReal` gates the JSON-LD but NOT the visible claim — violating the page's own stated integrity stance. **Why:** users see fabricated reviews presented as genuine on the single trust-deciding section. **Fix:** when `reviewsAreReal === false`, hide the claim line or render "Reviews appear after completed bookings." → `/impeccable audit`

2. **[P1] Contradictory badge-color language** (`badgeColors`, category-grid.tsx:17-28). Same label "Popular" renders in three fills (#C84518, #D9A441, #004E72); "Browse" tile is a fifth badge style. **Why:** users must hold a color→meaning map that is internally inconsistent. **Fix:** collapse to one neutral ink pill or one accent fill for every badge. → `/impeccable clarify`

3. **[P1] Duplicate offer in the first two viewport-heights.** Hero promo chip ("Use code {code}") and the carousel's first slide ("Save X% on your first booking") push the same code within ~1.5 screens; the chip also duplicates the carousel's `CopyCode` interaction. **Why:** reads as pushy and wastes the carousel's second slot on a repeat. **Fix:** keep the hero chip; drop the discount slide from the carousel (which then always shows the two value props). → `/impeccable distill`

4. **[P2] No focus-visible styling anywhere.** Cards, nav links, and carousel chevrons have rich hover states (`hover:-translate-y-1 hover:shadow-hero`, arrow-slide-in) but keyboard focus inherits only the browser outline; the postcode focus halo is also faint (30% opacity). **Why:** the perceived quality collapses for keyboard/screen-reader users. **Fix:** `focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2` on cards, nav, chevrons. → `/impeccable harden`

5. **[P2] Six CTA verbs + four price phrasings.** "Check" / "Book now" / "View details" / "Browse services" / "Find a pro" / "Refer now" / "View all" (×2); "From £15.00" (hero) vs "Starting at" (feature tile) vs "From" (wide tile). **Why:** first-timers can't tell browse from book; dilutes the one verb that matters. **Fix:** standardise category-level actions to "Browse {category}"; reserve "Book now" for post-selection; unify price phrasing. → `/impeccable clarify`

6. **[P3] Weak section separation + subtle input boundary.** Two adjacent #F9F9F9 bands ("Top-rated pros" then "Book without the phone-tag") blend together; postcode input rest-state uses `border-transparent`, so the field relies on white-fill-vs-#F9F9F9 (subtle) until focus. **Why:** the page rhythm momentarily reads as one long section. **Fix:** alternate the band tone or add a hairline divider; give the input a visible rest-state border. → `/impeccable layout`

7. **[P3] Two dead-end endings.** Out-of-area postcode → `/coming-soon?postcode=...` with no "notify me when we launch" recovery; footer install card ("Keep Urban Assist on your home screen") has no actionable button — the page's final beat is a dead-end ask. → `/impeccable onboard` / `/impeccable delight`

## Persona Red Flags

- **Jordan (first-timer):** the gate asks for a postcode before any price or value is shown; out-of-area postcodes dead-end with no recovery. Tile rows mix badges ("Top rated"/"Popular"/"Trending"/"New") with no explanation of what earns each label. No visible h1 (hero H1 is `sr-only` at 16px/400 — the visible headline is a styled div, so screen readers get no level-1 landmark).
- **Riley (stress tester):** "Reschedule free / zero cancellation fees" appears twice (hero.tsx:76, why-us.tsx:23) as absolute claims; the honest caveat ("Valid for new customers only. Terms apply.") is buried at 13px in the carousel. A stress tester finds the caveat and prices it against the over-claim.
- **Alex (power user):** nav is Home/Services/Bookings — no saved-pros, no by-trade shortcuts, no keyboard access; trending cards link to category pages, not directly bookable services, so a returning user pays an extra hop every time.

## Minor Observations

- CategoryGrid loads two image assets per tile (`ServiceImage` + a separate `<img src=…slug…webp>` icon) — redundant requests.
- Hero H1 force-breaks after "services," with `<br/>` — works now, fragile if copy is localized.
- `Rest.slice(0,2)` shows 3 of 6 fetched reviews — data under-used; the 3fr/2fr rail can look thin next to the ink featured card.
- Step numerals at `ink/60` ≈ 4:1 effective contrast — passes the 3:1 large-text floor but is borderline.
- Carousel slides are text-on-tint (three flat, image-less slides) — visually the weakest beat after the photographic hero; the promo slide duplicates the hero chip (P1 #3).
- Nice touch: HowItWorks numerals flip to accent-deep on group-hover; sticky left column is a good long-scroll anchor.
- Nav "Home" active state uses `border-accent` bottom border — good, but no `focus-visible` counterpart.

## Questions to Consider

1. If the page refuses to fabricate JSON-LD reviews for SEO integrity, why does the visible "Every review here is from a completed booking" claim still run over the demo fallbacks? Which audience does the discipline actually protect?
2. The postcode gate is the page's only conversion event — but does it *deliver* area-specific pricing, or does it just redirect to `/services`? If the latter, the gate is friction with no payoff.
3. The badge system encodes four meanings in four colors and a fifth in "Browse" — what happens when the catalog grows past the seven curated tiles? Is the system designed to scale, or only to look intentional for one screenshot?
