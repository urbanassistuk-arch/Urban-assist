# Urban Assist — Design System (Customer)

Reference spec for the customer app. Any new page/component must match these values exactly — do not invent new colors, fonts, spacing, or icon styles. **Live code is canonical**: tokens in `packages/ui/src/globals.css` + `packages/ui/tailwind-preset.js`; this document explains them.

> **Palette v2 (2026-08-15).** Brand colors moved from the warm terracotta/sage/stone family to a cool marine family built on four seeds: `#F9F9F9`, `#004E72`, `#092634`, `#FF6E42`. Section 2 defines every derived shade. Section 12 maps old → new hex for migration.

---

## 1. Brand

- **Name:** Urban Assist
- **Market:** United Kingdom (London & the South East first)
- **Currency:** GBP — always `£`, two decimals when pence exist (`£63.90`).
- **Logo mark:** rounded-square tile, background Marine `#004E72`, white "UA" monogram, weight 800. 34–36px square, radius 9px.
- **Wordmark:** "Urban Assist", weight 800. Ink `#092634` on light backgrounds, Neutral `#F9F9F9` on dark (footer).
- **Tone:** premium, calm, trustworthy. Never loud or urgent except true semantic states. British plain-spoken copy.

---

## 2. Color

### 2.1 The four seeds

| Seed | Hex | Role |
|---|---|---|
| **Neutral** | `#F9F9F9` | Page background |
| **Marine** | `#004E72` | Brand primary — logo, headings accents, links on dark, promo fills |
| **Ink** | `#092634` | Darkest color — headings, body-strong, footer background, CTA text on orange |
| **Ember** | `#FF6E42` | Action accent — CTAs, active nav, selection, highlights |

### 2.2 Full ramps

Every shade the UI may use. Nothing outside these ramps except the semantic colors in 2.5.

**Ember (orange) — action**

| Step | Hex | Use |
|---|---|---|
| 50 | `#FFF3EF` | Tinted hover background on tiles/rows |
| 100 | `#FFE3D9` | Selected-state background, promo tint |
| 200 | `#FFC7B3` | Decorative fills, progress track |
| 300 | `#FFA483` | Decorative only |
| 400 | `#FF8760` | **CTA hover fill** (with Ink text) |
| 500 | `#FF6E42` | **Base.** CTA fill (Ink text only), active nav underline, focus ring, badges with Ink text |
| 600 | `#E85A2E` | Pressed/active fill (Ink text) |
| 700 | `#C84518` | **`accent-deep`** — orange text/icons on white or Neutral at any size |
| 800 | `#A23811` | Orange text on Ember-100/200 tints |
| 900 | `#7C2B0D` | Rare — max-contrast orange |

**Marine (blue) — brand**

| Step | Hex | Use |
|---|---|---|
| 50 | `#EEF5F9` | Info-tinted surfaces |
| 100 | `#D6E7F0` | Selected/secondary chip background |
| 200 | `#ABCDDE` | Decorative, illustration fills |
| 300 | `#7BB0C9` | Decorative, footer icons |
| 400 | `#3F82A6` | Large-only text/icons on white |
| 500 | `#10618A` | Links/text on white ≥14px |
| 600 | `#004E72` | **Base.** Logo, brand fills (white text ✓ 9.0:1), section headings accent |
| 700 | `#013F5D` | Brand fill hover |
| 800 | `#023349` | Deep brand surface |
| 900 | `#092634` | = Ink seed; ramps converge here |

**Ink (blue-black) — text & neutral-cool ramp**

| Step | Hex | Use |
|---|---|---|
| 50 | `#F1F4F5` | Sunk surface behind white cards (`surface-sunk`) |
| 100 | `#E4E9EC` | **Hairline** — card borders, dividers |
| 200 | `#C2CCD2` | Input/tile borders (`input-border`) |
| 300 | `#93A3AC` | Disabled text/icons, placeholder art captions |
| 500 | `#51646E` | **`muted`** — metadata, descriptions, timestamps (5.9:1 on Neutral ✓) |
| 700 | `#2E4450` | Secondary headings, icon default |
| 900 | `#092634` | **Base.** H1–H3, prices, body-strong, footer bg, tab-bar active |

**Neutral (gray) — surfaces**

| Step | Hex | Use |
|---|---|---|
| 0 | `#FFFFFF` | Cards, header, inputs, sheets |
| 100 | `#F9F9F9` | **Base.** Page/body background |
| 200 | `#F1F3F4` | Alternating section band, skeleton base |

### 2.3 Token mapping (globals.css)

| Token | New value | Was |
|---|---|---|
| `--bg` | `#F9F9F9` | `#F5F1EB` warm stone |
| `--ink` | `#092634` | `#1F3A4D` slate navy |
| `--charcoal` | `#092634` (alias — one text dark now) | `#2B2B28` |
| `--accent` | `#FF6E42` | `#A9531F` terracotta |
| `--accent-hover` | `#FF8760` (hover **lightens**; text stays Ink) | `#8F4620` |
| `--accent-deep` | `#C84518` | `#8F4620` |
| `--muted` | `#51646E` | `#6B6A62` |
| `--hairline` | `#E4E9EC` | `#ECE6D9` |
| `--surface-sunk` | `#F1F4F5` | `#EFEAE1` |
| `--input-border` | `#C2CCD2` | `#E2DACB` |
| `--footer-muted` | `#8CA6B5` | `#9FB1BC` |
| `--footer-faint` | `#7E96A6` | `#7E93A0` |
| *(new)* `--brand` | `#004E72` | — (Marine had no slot; old system merged brand into ink) |
| *(new)* `--brand-strong` | `#013F5D` | — hover for brand fills |

### 2.4 Contrast matrix (verified, WCAG 2.1)

| Pair | Ratio | Verdict |
|---|---|---|
| Ink `#092634` on Neutral `#F9F9F9` | 14.5:1 | ✓ any size |
| Ink on White | 15.3:1 | ✓ any size |
| Ink on Ember-500 `#FF6E42` | 5.5:1 | ✓ any size — **this is the CTA pair** |
| Ink on Ember-400 `#FF8760` | 6.4:1 | ✓ any size — CTA hover |
| Muted `#51646E` on Neutral | 5.9:1 | ✓ any size |
| Muted on White | 6.2:1 | ✓ any size |
| White on Marine-600 `#004E72` | 9.0:1 | ✓ any size |
| White on Ink `#092634` | 15.3:1 | ✓ any size |
| Accent-deep `#C84518` on Neutral | 4.6:1 | ✓ any size |
| Footer-muted `#8CA6B5` on Ink | 6.0:1 | ✓ any size |
| Footer-faint `#7E96A6` on Ink | 4.9:1 | ✓ any size |
| **White on Ember-500** | **2.8:1** | ✗ **BANNED for text.** Icons/decoration only |

**Hard rules**
- Primary CTA = Ember-500 fill + **Ink text**, never white text. Hover = Ember-400 (lighter; text stays Ink). Pressed = Ember-600.
- Orange **text** on light backgrounds is always Ember-700 `#C84518` (`accent-deep`), never 500.
- Badge fills carry an explicit foreground, not a blanket `text-white`. Marine-600, `accent-deep` and `success-deep` take white; **Amber `#D9A441` takes Ink** (6.98:1) — white on amber is 2.25:1 and is banned for the same reason as white on Ember. Raw Sage `#6B8F6B` behind white is 3.64:1; badges use `success-deep` `#4E7050` instead.
- `--success` and `--amber` are **fill and icon colours**. Any text below 18px bold uses `--success-deep` / `--amber-deep`.
- A two-hue gradient cannot carry text. Ember→Marine has no foreground that works along its length: light text fails the Ember end and Ink fails the Marine end. Gradients behind text run between two colours on the **same** side of the light/dark line.
- Never pure black. Ink `#092634` is the darkest value in the system.
- Max 2 accent hues visible per screen besides Marine/Ink/Ember cores.
- Promo cards may use solid fills from: Marine-600 (white text), Ember-100 (Ink text), Ink-900 (white/Neutral text). No other one-off promo colors.

### 2.5 Semantic colors (unchanged hues, outside the four seeds)

| State | Token | Hex | Notes |
|---|---|---|---|
| Verified / success | `--success` / `--success-deep` | `#6B8F6B` / `#4E7050` | deep variant for text <18px bold |
| Star rating / in-progress | `--amber` / `--amber-deep` | `#D9A441` / `#8A6516` | stars stay amber |
| Error / cancelled / destructive | `--danger` | `#B23A2E` | watch for ambiguity next to Ember orange — if confusion shows in testing, deepen danger toward `#9E2B21` |

Semantic states always pair color with text/icon — never color alone.

---

## 3. Typography

- **Sans (everything):** `Outfit`, self-hosted via `next/font` (`--font-sans`), weights 400–800. Fallback `system-ui, sans-serif`.
- **Mono (utility):** `JetBrains Mono` (`--font-mono`) — prices in rails, postcode display, eyebrow labels (`font-mono-utility`).
- **Scale (measured & normalized from Urban Company audit):**
  - Page Display H1 (Desktop): 36px / weight 700–800 / line-height 44px / tracking -0.02em / Ink (40px on `lg`)
  - Page Display H1 (Mobile): 26–28px / weight 800 / line-height 32px / tracking -0.02em / Ink
  - Section Heading H2 (Desktop): 24px / weight 800 / line-height 32px / tracking -0.02em / Ink
  - Section Heading H2 (Mobile): 20–22px / weight 800 / line-height 28px / tracking -0.02em / Ink
  - Subsection H3: 16–18px / weight 700 / line-height 24px / Ink
  - Card Title: 14–16px / weight 700 / line-height 20–22px / Ink
  - Category Grid Label: 12px / weight 600 / line-height 16px / Ink
  - Body: 13–14px / weight 400 / line-height relaxed / Muted
  - Price: 14–16px / weight 800 / Ink, mono-utility in rails and card footers
  - Meta / Badges / Sub-service: 11–12px / weight 600–700 / Muted (uppercase + 0.04–0.14em tracking for eyebrows/badges)
  - Struck old price: 12px / Muted / line-through
- Floor: **11px**. No other families. Letter-spacing floor -0.03em.
- `text-wrap: balance` on H1–H3 where copy can wrap.
- **Type tokens (PR2, pixel-identical):** `text-caption` 11 · `text-meta` 12 · `text-body-sm` 13 · `text-sm` 14 · `text-body` 15 · `text-base` 16 · `text-lead` 17 · `text-title-xs` 18 · `text-xl` 20 · `text-title-sm` 22 · `text-2xl` 24 · `text-title` 26 · `text-title-md` 28 · `text-display-sm` 30 · `text-display-xs` 32 · `text-display` 36 · `text-display-lg` 58. Tokens carry no line-height (set at the call site). Never write `text-[Npx]` — the design-lint `arbitraryTextSize` gate fails the build. Hero display sizes 42/44/52/64px stay literal by design.

---

## 4. Spacing, Radius, Shadow, Z, Motion

Tokens from `tailwind-preset.cjs` — use the utilities, not raw values.

- **Radius:** `rounded-lg` 8px small controls & icon tiles · `xl` 14px cards (`--card-radius`) · `2xl` 18px imagery/promo · `3xl` 24px hero panels · full for pills.
- **Shadow:** `shadow-card` `0 4px 14px rgba(9,38,52,0.05)` · `shadow-hero` `0 8px 24px rgba(9,38,52,0.06)`. Never heavier.
- **Card Aspect Ratios:** Most-booked rail top image 4:3 (`aspect-[4/3]`) · Category icon tiles 1:1 (`56×56px` to `64×64px`) · Service detail hero 16:10 or 4:3 · Promo banners 4:1 desktop, 2:1 mobile.
- **Grid gaps:** 12px tight tiles · 16–20px card rows · 24–32px mobile section padding · 48–56px desktop section padding.
- **Container:** `max-w-page` (1440px), side padding 16px mobile (`px-4`) / 24px `lg` (`px-6`).
- **Section rhythm:** 48–56px between major sections on desktop; 24–32px on mobile; alternate White / Neutral-100 bands, max 2 background colors per page.
- **Z scale (semantic only):** `tabbar 40 · sticky 45 · header 50 · sheet/modal 60 · toast 70`. Never arbitrary z values.
- **Motion:** `duration-fast` 150ms · `duration-base` 250ms · `ease-out-soft` `cubic-bezier(0.22,1,0.36,1)`. Named animations only (`sheet-up`, `fade-in`, `toast-in`, `pop-in`, `draw-circle/check`, `float`, marquee). Motion conveys state, not decoration. Every animation respects `prefers-reduced-motion`.
- **Touch:** `tap` utility = 48px minimum target. Sticky bottom bars use `above-tabbar` + `safe-pb`.

---

## 5. Iconography

Two tiers — never mixed within one context:

- **UI chrome (nav, buttons, inputs, status, meta): lucide-react** line icons, default stroke (2px); `packages/ui` primitives themselves are Hugeicons-exclusive (`@hugeicons/react`) — do not mix inside one primitive. Sizes 14–20px inline, 24px nav.
- **Category/service illustration tiles: Arcticons subset** (`packages/ui/src/arcticons.tsx`, `<ArcticonIcon>`): 48-viewBox handcrafted line glyphs, stroke-width 2.5, `currentColor`. Used only where photographic tile art is missing (fallback chain in `SubcategoryIcon`: webp → Arcticon → lucide). License CC BY-SA 4.0 — attribution line lives on the About page; derivative markup documented in `packages/ui/src/arcticons.license.md`. Never below 32px render.
- Icon color follows text color of its context; standalone accents use Marine-600 or accent-deep, decorative marks `aria-hidden`.
- Star rating: lucide `Star` with `fill-amber text-amber`.
- Icon buttons: ≥48px hit area (`.tap`), radius full or `rounded-xl`, White fill, Ink-200 border. (2026-08-23: unified with the §9 ≥48 floor; the old 38px lower bound contradicted it.)

---

## 6. Imagery

- Real photography lives in `/public/images/services/` (`.webp`): category art (`cleaning.webp`), card scenes (`cleaning-card.webp`), subcategory tiles (`subs/*.webp`).
- `ServiceImage` / `SubcategoryIcon` components handle fallback: missing file degrades to icon-on-tile — never a broken image, never a 404 visible to the user.
- Style for new photography: bright, professional, UK-domestic, uniformed pros; not glossy stock.
- **Crop/ratio standards** (from the UC audit, `docs/uc-reference/NOTES.md` §0): **1:1** subcategory tiles · **4:3** rail/service cards · **21:9 mobile / 16:10 desktop** hero banners (UA's chosen banner crop; UC uses 16:9). Radii from §4 buckets. New media slots pick from these three — no novel ratios.
- **Video**: slots exist via `VideoLoop` (poster-first, `preload="none"`, source attached on first intersection, pauses offscreen, `prefers-reduced-motion` renders the poster image only). Ship a video only when a real ≤2MB 10–20s loop exists; the poster is the LCP element, never the video. No sound, ever.
- Placeholder (only when no art exists): Neutral-200 tile + centered lucide icon, then the diagonal-stripe pattern (`service-image.tsx` STRIPES) as the terminal fallback while any category still lacks real art. (2026-08-23: doc said "retired"; code still ships the fallback — reconciled in favour of the code.)

---

## 7. Components

### AppShell header
Sticky, White, 1px Hairline bottom border, `z-header`. Logo · location chip · global search (Neutral-100 fill) · primary nav (active = weight 700 + 2px Ember-500 underline) · cart · notifications. Mobile: bottom tab bar (`z-tabbar`), active item Ink + Ember dot.

### Buttons
- **Primary:** Ember-500 fill, **Ink text**, weight 700, radius `rounded-xl` (14px), padding ~11px 22px. Hover Ember-400, pressed Ember-600, focus ring 2px Ember-500 offset 2. Disabled: 40% opacity, no pointer events.
- **Secondary:** White fill, 1.5px Marine-600 border + Marine-600 text; hover fills Marine-600/white text.
- **Tertiary/text link:** accent-deep `#C84518`, weight 700, no underline until hover.
- **Destructive:** danger fill, white text (danger passes with white).

### Cards
White, 1px Hairline border (or `shadow-card` borderless for rails), `--card-radius` 14px. Image top (4:3 rails, square tiles), 12–14px padding: title 700 Ink → rating row (amber star + count, Muted) → price (mono-utility, Ink). Badge top-left: success fill, white text ("Popular", "Verified").

### Rails (Most booked / trending)
Horizontal snap row: `snap-x snap-mandatory`, `scrollbar-none`, 220px cards, `-mx-4 px-4` bleed on mobile. Hide rail below 3 unique items. The mobile home renders these through one generic `ServiceRail` (title + See-all pill + card row); rating line appears **only** when real data exists — fallback/demo entries carry no ratings, cards degrade to the category-name line.

### Mobile home delivery & IA (2026-08-20)
- **One tree per request.** `isMobileUA()` (`apps/customer/lib/device.ts`) reads the user agent in the landing page (`force-dynamic`) and renders either `MobileHome` or the desktop tree — never both hidden by CSS. No `lg:hidden` gating inside the mobile tree (it would blank mobile-UA tablets ≥1024px).
- **Section order** (UC utility-first): sticky header (location + search) → category grid card → editorial HeroCard (Ink fill, art, PostcodeGate, Ember CTA) + quick-action strip → "Most booked services" rail (white band) → "Popular right now" rail (Neutral band) → Spotlight editorial cards → promo slot → trust strip → top pros → how-it-works → reviews → help → footer.
- **Search placeholder** rotates 4 real taxonomy service names every 3.5s while the field is empty; static under `prefers-reduced-motion` (checked in JS — a placeholder swap escapes the CSS reduced-motion clamp). The input's `aria-label` is the stable accessible name.
- **Header location chip** shows the saved postcode at every breakpoint (truncated ~5.5rem below `sm`).

### Category "select a service" sheet
One White card per category: 3–6-col grid of image tiles (64px rounded-2xl) + 11px bold label + service count. Hover: tile bg → Ember-50.

### Location bar
`MapPin` Marine-600 + postcode (uppercase, 0.03em) + Muted region + "Change" outline chip. No saved location → inline compact PostcodeGate.

### Promo cards
Solid fill per rule 2.4 only, radius 18px, optional uppercase tag pill (translucent white), bold title, CTA per button spec. Max one promo band per page.

### Trust chips / Promise box
White pill or card, Hairline border, success icon + 12px bold Ink label. Copy must reflect the real vetting workflow — no claims (DBS, insurance) that provider records don't back.

### Reviews
Summary: large bold average (Ink) + count (Muted) + 5-row bar chart, amber fill on Hairline track. Card: name + amber star, Muted date/location, Ink text. Marquee rows use `marquee-track` (pauses on hover, static under reduced motion).

### Footer
Ink `#092634` background. Headers Neutral `#F9F9F9` weight 700; links `--footer-muted #8CA6B5`; divider `rgba(249,249,249,0.14)`; copyright `--footer-faint #7E96A6` 12px. Copy: "© 2026 Urban Assist Services Ltd. Registered in England & Wales. All rights reserved."

### Forms
Inputs: White fill, Ink-200 border, radius 12px, 16px text (prevents iOS zoom), placeholder Muted (5.9:1 ✓). Focus: Ember ring per global `:focus-visible`. Errors: danger text below field + `aria-invalid` + `role=alert`.

### Skeletons
shimmer (`Skeleton`, shimmer by default), Neutral-200 blocks matching final layout. Every route segment keeps a `loading.tsx` (parent segment files cover child routes).

---

## 8. States & Semantics

- **Verified/trust:** success green. **Pending/in-progress:** amber + explicit text label. **Error/cancelled:** danger + text. Never color alone.
- **Hover:** fills shift one ramp step; cards/tiles border → Ember-500 or bg → Ember-50. No scale/shadow pops (small `active:scale-[0.98]` on tap targets is the one exception, already shipped).
- **Selected:** Ember-100 bg + Ink text, or Ember-500 underline for nav.
- **Disabled:** 40% opacity, no pointer events, `aria-disabled` where element stays focusable.
- **Focus:** global 2px Ember-500 outline, offset 2px — never removed, never restyled per-component.

---

## 9. Accessibility floor

WCAG AA. Body text ≥4.5:1 (see matrix 2.4), large text ≥3:1, UI text ≥11px, touch targets ≥48px (`tap`), reduced-motion honored globally, semantic landmarks + skip link (already in AppShell), OTP auth flows must work for email and phone.

---

## 10. Content Rules

- Service names, prices, categories trace to the real Supabase catalog. No invented services, prices, ratings, or review counts — surfaces hide rather than fabricate (see top-pros pattern).
- Honest V1: manual provider assignment; never promise automation, availability windows, or vetting claims the backend doesn't hold.
- No filler marketing copy; every card carries a real name and price.

---

## 11. Page Inventory

Live routes are the source of truth (`apps/customer/app`): home (dual mobile/desktop layouts), `/services` (rail + directory), category/subcategory/service detail, browse, cart, book flow, bookings + detail, account, reviews, referrals, help/about/legal. The historical `.dc.html` mockups are superseded — do not reference them.

---

## 12. Migration map (palette v1 → v2)

Apply at the token layer (`packages/ui/src/globals.css`); component classes reference tokens, so most call sites need no edits. Grep for raw hex stragglers after.

| Old (v1) | New (v2) |
|---|---|
| `#F5F1EB` warm stone bg | `#F9F9F9` |
| `#1F3A4D` slate navy | `#092634` (text/footer) · `#004E72` (brand fills/logo) |
| `#2B2B28` charcoal | `#092634` |
| `#A9531F` / `#C1622E` terracotta | `#FF6E42` (fills, Ink text) · `#C84518` (text) |
| `#8F4620` accent-hover/deep | `#FF8760` (hover fill) · `#C84518` (deep) |
| `#6B6A62` muted | `#51646E` |
| `#ECE6D9` hairline | `#E4E9EC` |
| `#EFEAE1` surface-sunk | `#F1F4F5` |
| `#E2DACB` input border | `#C2CCD2` |
| `#9FB1BC` / `#7E93A0` footer | `#8CA6B5` / `#7E96A6` |
| shadow rgba(31,58,77,…) | rgba(9,38,52,…) |
| stripe placeholders `#EDE6D8…` | retired — Neutral-200 + icon |

**Known behavioural change:** primary buttons flip from white-on-terracotta to **Ink-on-Ember** (white on `#FF6E42` fails AA at 2.8:1). Hover direction flips to lighter. Audit any component assuming white CTA text during rollout.
