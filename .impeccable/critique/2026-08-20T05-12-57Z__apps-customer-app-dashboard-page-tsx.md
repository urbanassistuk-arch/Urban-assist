---
target: customer home (mobile + desktop)
total_score: 29
max_score: 36
na_heuristics: 9
p0_count: 0
p1_count: 2
timestamp: 2026-08-20T05-12-57Z
slug: apps-customer-app-dashboard-page-tsx
---
# Critique — Urban Assist customer home (mobile + desktop trees)

Method: dual-agent (A: design review w/ live inspection at 390x844 + 1440x900 · B: detector + mechanical sweep)

## Design Health Score (Nielsen, renormalized — h9 n/a on this browse/marketing surface)

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 3 | Disabled hero "Check" at 50% opacity reads broken, not waiting |
| 2 | Match system/real world | 4 | Genuinely UK-domestic language, postcode-first |
| 3 | User control & freedom | 3 | Review marquee can't be scrubbed back; no touch pause |
| 4 | Consistency & standards | 2 | Two desktop card grammars; off-token #F1F3F4 band; 3D icons vs flat system |
| 5 | Error prevention | 3 | Postcode gate, real promo codes only |
| 6 | Recognition over recall | 4 | Prices on tiles, code inline, rotating real-service placeholder |
| 7 | Flexibility & efficiency | 3 | 3 entry paths; no rebook shortcut for returners |
| 8 | Aesthetic & minimalist | 3 mobile / 2 desktop | Promo slab ⅔ empty at 1440; bento repeats near-identical art |
| 9 | Error recovery | n/a | No reachable error states on this surface |
| 10 | Help & documentation | 4 | Need-a-hand section, honest PWA install steps |
| **Total** | | **29/36** | Mobile ≈3.2/4, desktop ≈2.9/4 |

## Design specificity: AUTHORED, with one imported organ
Ink-on-Ember discipline everywhere (measured live), specific brand voice, bespoke empty-marketplace logic (dedupe rails, self-hiding sections, JSON-LD only for real reviews). Exception: nine glossy 3D category icons open the mobile page — foreign to the flat Ink/Marine/Ember system, first thing a visitor sees.
Detector: clean (0 findings, validity-probed). Mechanical sweep: 1 raw hex in className (mobile-home.tsx:204 #F1F3F4 — corroborates h4), 7 sub-11px strings (footer 6-7px decorative; £10+ chips at 10px functional — corroborates low-vision flags), 1 arbitrary offset (-top-[7px] tab dot). No a11y-mechanical violations (alt, onClick, h-screen all clean).
Browser overlay skipped: shared browser contention (parallel assessment held the instance).

## Priority issues
- **[P1] Fabricated metric on the trust surface** — "Trusted by thousands of UK households" (testimonials.tsx:44) with 1 provider, 2 reviews signed "Verified Customer". Violates honest-V1. Fix: provable claim ("Every review below is from a completed booking") or cut. → /impeccable clarify
- **[P1] Review copy leaks structured data** — "[Stood out: Professional, Clean work]" raw inside quotes, both trees. Destroys authenticity. Fix: strip suffix in homepage-data or render as trait chips. → /impeccable polish
- **[P2] Mobile category icons off-system** — 3D clipart at the most valuable pixel. Fix: one flat icon family on token tiles (the ink "All services" tile shows the target feel). → asset work + /impeccable polish
- **[P2] Desktop bento = second unreconciled design system** — 4 card anatomies, inline hex, repeated art, unearned "TRENDING/Popular Choice/Top rated" badges (soft honest-V1 breach). Fix: collapse to FeaturedServices card grammar, cut data-less badges. → /impeccable distill
- **[P2] Promo carousel collapses at 1440** — max-w-md text in full-width slab, ~65% empty; chevrons near-invisible on #FFE3D9. Fix: cap slide width or add right art slot; raise chevron contrast. → /impeccable layout
- **[P3] Disabled Check button** — ghosted accent reads as bug. Enable + validate on submit, or neutral outline disabled style. → /impeccable polish

## Persona red flags
- First-timer (phone): 3D icon grid is the first screen; "£10+" chip vs only bookable £30 service = first price shown is unbookable.
- Returning customer: no rebook rail, "My bookings" buried; most profitable journey = stranger's path.
- Low vision: marquee has no touch pause; 10px price chips; disabled button at half contrast.

## Minor observations
Hero "From £15.00" vs grid "£10+" (two from-prices, hero.tsx:104); #F1F3F4 only off-token surface; "Popular right now" rail dead path when mostBooked empty; footer For-Providers = 3 coming-soon links; StepArt thumbnails not visually apparent at 1440; mobile footer drops links desktop promotes (Refer a friend unreachable on mobile); both desktop reviews signed "Verified Customer" (displayName helper exists in TopPros).

## Questions to consider
1. If the icons are the brand's first word, why are they the only unauthored element?
2. Is the desktop bento worth maintaining with 2 services — would a denser, mobile-disciplined desktop home read more premium than a wide page revealing emptiness?
3. What does this page do for the customer who already trusts you? Rebooking: V2 feature or the actual business?
