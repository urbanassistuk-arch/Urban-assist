# Claude Code Prompt — "Chef on Demand" Premium Service (Urban Assist)

> How to use: paste everything below the line into Claude Code, or save this file as
> `docs/chef-service-spec.md` in your repo and just type: `Read docs/chef-service-spec.md and execute it.`

---

## 0. Analyze first — do NOT code yet

1. Explore this repository and identify: the frontend framework, routing structure, state management, styling approach, the existing services listing/home screen, the existing booking flow, the admin panel structure, and the database/Supabase layer with its migration conventions.
2. Open and read `docs/wireframes/urban-assist-chef-service-wireframe.html` — it is the visual source of truth for every screen below (S1–S6, including annotations).
3. Then output ONLY: (a) the list of files you plan to create/modify, (b) implementation order, (c) any questions for me. Wait for my approval before writing code.

## 1. Business context

Urban Assist is a home-services app (cleaning, plumbing, electrician, etc.) where each service shows an approx. fixed price. We are adding ONE new premium service: **Chef on Demand** — booking a professional chef for home parties/events. This is the founder's priority service and the main revenue driver. Non-negotiable rules:

- NO fixed price is ever shown for this service. The price is negotiated by our admin over a phone call.
- A "booking" is a lead capture, not a payment: customer submits a request → admin calls → admin sets the quoted price → customer accepts → booking confirmed.
- This service gets special visual treatment everywhere: gold/premium styling, top placement, badges. All other services stay visually unchanged.

## 2. Database (Supabase migration)

Create table `chef_bookings`:

```
id              uuid pk default gen_random_uuid()
user_id         uuid references auth.users not null
event_date      date not null
time_slot       text not null               -- lunch / evening / dinner
guests          int not null
cuisine         text[] not null
dishes_count    int not null
venue_type      text not null               -- home_kitchen / outdoor / community_hall
helpers_count   int default 0
address         text not null
notes           text
status          text not null default 'requested'
                check (status in ('requested','quoted','confirmed','completed','cancelled'))
quoted_price    numeric                     -- NULL until admin sets it
quote_summary   text
chef_payout     numeric                     -- admin only
assigned_chef_id uuid
admin_notes     text
created_at      timestamptz default now()
updated_at      timestamptz default now()
```

- Enable RLS: customers can insert and read only their own rows; admin role has full access.
- Add an `updated_at` trigger.
- Status flow: `requested → quoted → confirmed → completed` (cancel allowed from requested/quoted).

## 3. Customer app screens (wireframes S1–S4)

**S1 — Home screen**
- Add a gold-bordered hero banner ABOVE the service grid: "Book a Chef for Your Party 🎉", subtext "Pro chefs cook & serve at your home. Menu & price fixed personally on call.", CTA button "Request Callback — Free" (gold).
- In the services grid: pin the Chef card at position 0, full-width, gold border, "★ PREMIUM" + "MOST BOOKED" badges, label "Price on call". Do NOT touch other service cards or their approx. prices.

**S2 — Service landing page `/services/chef-on-demand`**
- Hero image placeholder, trust chips (Verified Chefs · 4.8 Rated · Cooks in YOUR kitchen), 3-step "How it works" where step 2 is explicitly "We call & fix menu + price", "What's included" list, reviews placeholder, sticky gold CTA "Request Callback — Free" with microcopy "No advance needed · Final price fixed on call". No payment UI, no price.

**S3 — Booking request form `/services/chef-on-demand/book`**
- Fields: event date picker, time-slot chips (Lunch 12–3 / Evening 5–8 / Dinner 8–11), guests stepper, cuisine multi-select chips (Bengali / North Indian / Chinese / Continental / Mughlai), dishes-count stepper, venue chips (Home kitchen / Outdoor / Community hall), helper toggle (+1), address, notes textarea.
- Show an info note instead of a price box: "💬 Our team will call you within 30 min to finalize the menu & exact price. No payment now."
- Submit → insert row with status `requested` → redirect to S4. Client-side validation on required fields.

**S4 — Request status `/bookings/chef/[id]`**
- Status timeline: Requested → Quoted → Confirmed → Completed.
- When `quoted_price` is set, render a gold quote card: amount, `quote_summary`, "Accept & Confirm" button (sets status `confirmed`) and "Discuss Again" (adds a note for admin).
- "📞 Call booking manager" button (tel: link).
- Subscribe to realtime updates on this row so the quote appears without refresh.

## 4. Admin panel screens (wireframes S5–S6)

**S5 — `/admin/chef-requests`**
- Dedicated sidebar entry "Chef Requests" with a live count badge of `requested` rows.
- Status filter tabs (New / Quoted / Confirmed / Completed / Cancelled), table columns: ID, customer name + phone, event date, guests, cuisine · dishes, slot, status pill, action.
- `requested` rows sort first and show a one-tap "📞 Call" button.

**S6 — `/admin/chef-requests/[id]`**
- Left column: read-only card of everything the customer submitted (this is the admin's call script) + chef assignment picker.
- Right column — quote builder: tap-to-call button, `quoted_price` input, `quote_summary` input (customer-visible), `chef_payout` input, internal-only margin display (quoted_price − chef_payout, NEVER sent to customer), admin notes/call log.
- Buttons: "Send Quote" (sets `quoted_price`, `quote_summary`, status → `quoted`) and "Mark CONFIRMED" (status → `confirmed`).

## 5. Design tokens

Use these ONLY for chef-service elements, everything else unchanged:

```
gold primary:  #C9A227   (borders, CTAs, badges)
gold tint bg:  #FDF3D7 / #FDF8EA
gold text:     #8A6D12
```

## 6. Acceptance criteria

- [ ] No rupee amount is rendered anywhere for the chef service before a quote exists
- [ ] Chef hero + pinned premium card visible on home; other services untouched
- [ ] Form creates a `chef_bookings` row with status `requested`; no payment step exists in this flow
- [ ] Admin sets price → customer sees quote card in realtime → Accept sets `confirmed`
- [ ] `chef_payout` / margin never exposed via customer-facing queries (verify RLS + select policies)
- [ ] Fully responsive on mobile (Capacitor app)
- [ ] Typecheck + existing tests pass after each phase

## Working style

Work in 3 phases and commit after each: (1) DB migration + types, (2) customer screens S1–S4, (3) admin screens S5–S6. Reuse existing components, hooks, and patterns from this repo wherever possible instead of creating parallel ones. After each phase, run the typecheck and tell me what to manually verify.
