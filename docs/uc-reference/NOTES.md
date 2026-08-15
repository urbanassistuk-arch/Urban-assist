# Urban Company UI Reference & Computed Measurements (Mobile & Desktop)

Comprehensive UI audit and devtools computed style measurements of Urban Company across 375×812 (mobile web / app shell) and 1440×900 (desktop browser).

> **Live-capture corrections (2026-08-16).** A verification pass against the live site (screenshots in this folder) corrected several estimated values below — the corrected table in §0 wins on conflict.

## 0. Verified measurements + capture inventory (2026-08-16)

Captured with devtools `getComputedStyle` on `urbancompany.com/kolkata/homes` and `/kolkata-professional-home-cleaning`. Mobile app-style UI is **user-agent-sniffed** — it renders only with a mobile UA (emulated iPhone); pure viewport resize keeps the desktop layout (breaks below ~768px with horizontal overflow, no reflow). UC desktop uses the system font stack (`-apple-system…`), weight 600 for display, near-black `#0F0F0F` text on white.

| Role | Desktop (1440) — measured | Mobile UA (375) — measured |
|---|---|---|
| H1 / display | 36px / 600 / lh 44 | 24px / **700** / lh 32 |
| Section H2 | **36px / 600 / lh 44** (same as H1) | 20px / 700 / lh 28 |
| Sheet sub-head (`Full apartment`) | 28px / 700 / lh 40 | 20px / 700 / lh 28 |
| Card title | **16px / 600** | 16px / 600 |
| Body dominant | 14px / 400 | 14px / 400 |
| Meta / footer links / price label | 12px (price "Starts at" = 12px / **700**) | 12px / 400–700 |
| Section spacing (H2→H2, incl. content) | 445–495px blocks | gray full-width band separators between sections |
| Image ratios in use | 1:1 (tiles), 4:3 (1.34 rail cards), 16:9 (1.77 banners) | same |
| Add button | white fill, 1px `#C5B4F5` (light purple) border, radius 8, 16px text | same, overlaid on bottom edge of 4:3 thumb |
| Videos | **none found on either surface** | none |
| Footer | compact light-gray band: logo, 4 cols (Company / For customers / For professionals / Social+store badges), 12px/400 links, thin divider, legal line with CIN | same stacked |

Other verified specifics: rating presentation is `★ 4.81 (1.7 M bookings)` with dashed underline (tappable); UC Promise card = 3 green checkmark rows in bordered white card; sticky right cart card on desktop category ("No items in your cart"); service-detail is a centered modal on desktop driven by a `?screen=` URL param (deep-linkable), option groups as accordion sections with horizontally scrolling price chips (`1 BHK ₹3,199 …`) and an inline "Please note" info section; floating pill `≡ Menu` button bottom-center on mobile category pages; inline "Best value" promo card sits *between* service line-items (UA keeps its max-1-promo rule instead).

**Capture inventory** (this folder): `home-desktop-1440.jpeg`, `home-mobile-app-375.jpeg`, `category-cleaning-desktop-1440.jpeg`, `category-cleaning-mobile-app-375.jpeg`, `service-detail-sheet-desktop-1440.jpeg` — all full-page.

**Not capturable**: checkout/slot-picker and account/bookings sit behind OTP login (Indian mobile number) — analyze structurally from UA's own shipped booking flow instead; UC's native-app-only surfaces are out of reach of web capture.

---

## 1. Surface: City Home (`/kolkata/homes` / `/homes`)

### 1.1 Typography (Computed Devtools Measurements)
- **Hero Title / Display H1**:
  - Desktop: `font-size: 36px` (`2.25rem`), `line-height: 44px`, `font-weight: 600` (`os_semi_bold`), `letter-spacing: -0.02em`, `color: rgb(15, 15, 15)` (`#0F0F0F`).
  - Mobile: `font-size: 24px` (`1.5rem`), `line-height: 30px`, `font-weight: 700`, `letter-spacing: -0.02em`.
- **Section Heading (H2)**:
  - Desktop: `font-size: 24px` (`1.5rem`), `line-height: 32px`, `font-weight: 700`, `color: rgb(15, 15, 15)`.
  - Mobile: `font-size: 18px` (`1.125rem`), `line-height: 24px`, `font-weight: 700`.
- **Card Title / Category Label**:
  - Category Grid Tiles: `font-size: 12px` (`0.75rem`), `line-height: 16px`, `font-weight: 400-500`, `text-align: center`, `color: rgb(15, 15, 15)`.
  - Rail Card Title: `font-size: 14px` (`0.875rem`), `line-height: 20px`, `font-weight: 600`, `color: rgb(15, 15, 15)`.
- **Body & Meta**:
  - Subtitle: `font-size: 13px-14px`, `line-height: 18px-20px`, `color: rgb(84, 84, 84)` (`#545454`) / `rgb(117, 117, 117)` (`#757575`).
  - Rating Text: `font-size: 12px`, `line-height: 16px`, `font-weight: 600`, `color: rgb(15, 15, 15)` or `rgb(7, 121, 76)` for badges.
  - Price: `font-size: 14px-16px`, `line-height: 20px`, `font-weight: 600`, `color: rgb(15, 15, 15)`.
  - Struck price: `font-size: 12px`, `line-through`, `color: rgb(117, 117, 117)`.

### 1.2 Spacing & Layout Rhythm
- **Desktop Container**: `max-w-[1232px]`, margin `auto`, side padding `24px` to `32px`.
- **Mobile Container**: Full width with `16px` side padding (`px-4`).
- **Section Rhythm**: Vertical padding between major sections is `48px` (`py-12`) on desktop, `24px-32px` (`py-6` to `py-8`) on mobile.
- **Category Grid Card Container**:
  - Desktop: Card width `481px`, padding `24px 24px 32px`, border `1px solid rgb(227, 227, 227)`, radius `8px-12px`.
  - Grid: 3 columns (`grid-cols-3`), tile spacing `16px` horizontal, `16px` vertical.
  - Tile icon: `56×56px` square, `border-radius: 8px`, `background-color: rgb(245, 245, 245)`.

### 1.3 Color Palette & Accent Usage
- Background: Base `#FFFFFF` with alternating section bands in `#F5F5F5` / `#EDEDED`.
- Text: Primary `#0F0F0F`, Muted `#545454` / `#757575`.
- Borders / Dividers: `#E3E3E3` / `#EDEDED`.
- Accent / CTA: Purple `#6E42E5` in UC (**UA Adaptation: Ember `#FF6E42` CTA fill + Ink `#092634` text; Marine `#004E72` brand marks; Neutral `#F9F9F9` background**).
- Ratings: Star `#D9A441`, Verified badges `#07794C` (Green).

### 1.4 Rails & Cards
- **Most Booked Rail**:
  - Snap scroll row: `snap-x snap-mandatory`, `overflow-x-auto`, `scrollbar-none`.
  - Card width: `220px-240px` (desktop), `180px-200px` (mobile).
  - Card layout: Top image 4:3 aspect ratio (`rounded-t-xl`), card body padding `12px`, card title `14px 600`, rating row (amber star + count), price row (`14px bold`).
  - Card border/shadow: `1px solid #E4E9EC` or `box-shadow: 0 4px 14px rgba(9, 38, 52, 0.05)`.

### 1.5 Header & Sticky Navigation
- **Desktop Header**:
  - Height: `72px` sticky, background `#FFFFFF`, bottom border `1px solid #E4E9EC`, `z-index: 50`.
  - Layout: Left logo (`108px` width) → Navigation tabs ("Homes", "Services") → Location & Search control (`48px` height combined input with location chip on left + search input right) → Right icons (Cart badge + Profile menu).
- **Mobile Header**:
  - Height: `56px` sticky, location selector chip (`MapPin` + current location + chevron), search icon, notifications.
  - Bottom Tab Bar: `56px-60px` height, `z-index: 40`, 4 items (Home, Bookings, Rewards, Account).

---

## 2. Surface: Category & Subcategory Page (e.g. Bathroom Cleaning, Electricians)

### 2.1 Layout Architecture (Desktop vs Mobile)
- **Desktop Layout (2-3 Column Split)**:
  - Left Column (`w-[280px]` sticky sidebar): Vertical sub-service category navigation list (e.g., "Deep Cleaning", "Kitchen Cleaning", "Mini Services"). Active item has highlighted background + bold label.
  - Center/Right Column (`flex-1`): Category hero banner → Subcategory service section with service cards grouped by subcategory → Inclusions/exclusions drawer/modal → FAQ accordion → Customer reviews histogram.
- **Mobile Layout**:
  - Sticky sub-service horizontal scroll rail below category hero.
  - Stacked vertical service cards.
  - Floating sticky bottom cart bar (`above-tabbar`, height `56px-64px`).

### 2.2 Service Card Anatomy
- **Horizontal Split Layout (Mobile & Desktop Cards)**:
  - Left Section (70%):
    - Service Title: `15px-16px`, `font-weight: 700`, Ink text.
    - Rating & Review Badge: Amber star + rating score (e.g., `★ 4.82 (124)`).
    - Price Anchoring: Base price `£49` (Ink bold) + struck original price `£59` (Muted line-through) + duration `• 60 mins`.
    - Inclusions snippet: 2 bullet items (12px Muted) with "View details" tertiary link.
  - Right Section (30%):
    - Image thumbnail: `100×100px` to `120×120px` square, `border-radius: 12px`, object-cover.
    - "+ Add" / Stepper Button: Width `80px-90px`, height `36px`, Ember-500 fill with Ink text, `rounded-lg`, positioned directly under or overlaid at bottom of image thumbnail.

### 2.3 Sticky Cart Bar
- Appears when ≥1 service is added to cart.
- Height: `56px-64px`.
- Left: Item count pill + total price in bold.
- Right: "View Cart" / "Continue" primary button.

---

## 3. Surface: Service Detail / Option Package Sheet

### 3.1 Modal & Bottom Sheet Anatomy
- **Mobile Bottom Sheet**: Slides up from bottom (`sheet-up` 250ms), radius `16px 16px 0 0`, drag handle indicator top.
- **Desktop Modal**: Centered dialog `max-w-[640px]`, radius `18px`, shadow `shadow-hero`.
- **Content Flow**:
  1. Service Hero Image / Video Slot (16:9 ratio, tap-to-play poster).
  2. Service Title & Rating Summary.
  3. Package/Option Selector: Radio cards with SKU name, duration, description, and price delta.
  4. Inclusions vs Exclusions: Two side-by-side or stacked sections with checkmarks (green) and cross marks (muted red).
  5. FAQ Accordion: Clean divide-y expandable questions.
  6. Verified Reviews & Ratings Histogram: Bar chart (5 to 1 stars).
  7. Sticky Add to Cart Footer: Total price + Add button.

---

## 4. Surface: Promo & Marketing Banners

### 4.1 Layout & Placement
- Frequency: Max 1 promo banner per page in Urban Assist (clean, non-cluttered).
- Aspect Ratio: Desktop 4:1 / 3:1 (`min-h-[140px]`), Mobile 2:1 (`min-h-[110px]`).
- Layout:
  - Left 60%: Tag pill (e.g. "LIMITED OFFER"), bold discount title (e.g. "Save 15% on your first clean"), promo code chip (`FIRST15` with copy affordance), primary CTA.
  - Right 40%: High-quality contextual photo crop (domestic service pro).
- Color Fills: Marine-600 (`#004E72` with white text), Ember-100 (`#FFE3D9` with Ink text), or Ink-900 (`#092634`).

---

## 5. Surface: Header & Footer IA

### 5.1 Desktop Header Parity
- Sticky header height: `72px`.
- Left: Brand Logo (34px tile + bold wordmark).
- Center-left: Navigation links ("Services", "How It Works", "About").
- Center-right: Integrated Location selector (`MapPin` + UK postcode) + Global search bar.
- Right: Cart badge button + Account / Login button.

### 5.2 Desktop Footer Parity
- Background: Ink `#092634`.
- Grid: 4-5 columns:
  - Column 1: Brand Wordmark, company description, trust accreditation, registered company number.
  - Column 2: Popular Categories (Cleaning, Plumbing, Electrical, Gardening, Carpentry).
  - Column 3: For Customers (How it works, Pricing, Reviews, Help Centre, Contact).
  - Column 4: For Professionals (Join as a Partner, Partner Portal, Verification Standards).
  - Column 5: Legal & Privacy (Terms of Service, Privacy Policy, Cookie Policy, Modern Slavery Statement).
- Bottom Bar: Divider line `rgba(249, 249, 249, 0.14)`, copyright text, payment methods / security logos.

---

## 6. Motion & Interaction Standards
- **Durations**:
  - Micro-interactions (hover, button press): `150ms` (`duration-fast`).
  - Sheet transitions, accordion toggle, modal entrance: `250ms` (`duration-base`).
- **Timing Function**: `cubic-bezier(0.22, 1, 0.36, 1)` (`ease-out-soft`).
- **Reduced Motion**: Full compliance (`@media (prefers-reduced-motion: reduce)` removes translates, limits animations to instant or subtle opacity).
