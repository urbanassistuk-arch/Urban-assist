# Plan: honest "near you", and removing the dead saved-pros UI

Handoff document. Two independent tasks; ship them as two commits. Both are
small — the value is in the constraints, not the volume.

Branch off `feat/mobile-conformance-service-first-browse` (or `main` once it is
merged).

## Ground rules

- **Palette v2 is frozen.** Tokens only, no new hex. Primary CTA is Ember fill
  with Ink text (`text-on-accent`); `text-white` on accent is banned at 2.8:1.
- **Honest V1** (`docs/uc-reference/GAP-MATRIX.md` §0.2): surfaces hide rather
  than fabricate. Never invent counts, distances, ratings or claims.
- Motion is CSS/`Reveal` only; framer-motion stays quarantined.
- Run after each task: `pnpm -r typecheck && pnpm test && pnpm design:lint`,
  then `pnpm --filter @urban-assist/customer build`.
- **`next build` needs Node 22.** System Node 25 crashes it (0xC0000005 / OOM).
  Use the portable Node 22 and `NODE_OPTIONS=--max-old-space-size=6144`.

---

## Task A — "Top-rated pros near you" is not near you

`fetchTopPros()` (`apps/customer/lib/homepage-data.ts:210-224`) selects the top
6 approved providers by `rating_avg`. There is no geo predicate anywhere. The
heading in `apps/customer/components/mobile-home.tsx:261` says "near you"
regardless, for every visitor, including anonymous ones.

### The trap — read this before touching anything

`getHomepageData` (`homepage-data.ts:269`) is wrapped in:

```ts
unstable_cache(async () => {...}, ['homepage-data'], { revalidate: 300 })
```

with a comment stating the invariant plainly: *"All six sections are public
(anon-readable RLS) and **none are user-specific**, so the whole bundle sits in
the Next data cache for 5 minutes."*

The cache key has **no user dimension**. Adding location filtering *inside* that
function serves the first visitor's location-filtered list to every other
visitor for the next 5 minutes. Do not put per-user data inside
`getHomepageData`. Location must be applied **outside** the cached bundle, per
request. The landing page is already `export const dynamic = 'force-dynamic'`
(`app/(dashboard)/page.tsx:17`), so a per-request step costs no static caching.

### Second constraint — sort, do not filter

There are **2 approved providers**, and both have `provider_location` rows. A
radius filter would empty the rail most of the time, and `TopPros` already
returns `null` when the list is empty — so a hard filter mostly deletes the
section. Sort by distance instead. Sorting never empties anything.

### Required behaviour

| Visitor | Heading | Order |
|---|---|---|
| No known location (anon, or no address with coords) | **"Top-rated pros"** | rating desc, then rating_count desc — current behaviour, unchanged |
| Known location | **"Top-rated pros near you"** | distance asc, then rating desc |

The label is earned by the data, not hardcoded. That is the whole point of the
task: today the copy makes a claim the query does not support.

### Implementation

1. `homepage-data.ts` — extend the `HomepagePro` type with an optional
   `lat`/`lng` (or a `distanceKm` filled in later). Add `location:provider_location(lat,lng)`
   to the `fetchTopPros` select. This stays inside the cached bundle: provider
   coordinates are not user-specific, so the invariant holds.
2. New helper, outside the cache — put it next to the page or in
   `apps/customer/lib/`: read the signed-in customer's default address
   (`addresses`, `is_default` desc, `limit 1`) and return `{lat, lng} | null`.
   `app/(dashboard)/browse/page.tsx` did exactly this before the Stage-B rewrite —
   check `git show` for that file if you want the prior shape.
3. `app/(dashboard)/page.tsx` — after `getHomepageData()`, if a customer
   location exists, sort `data.topPros` by distance and pass a flag
   (e.g. `nearYou: true`) into `MobileHome`. Do **not** mutate the cached object
   in place; copy it (`[...data.topPros]`) — `unstable_cache` returns a shared
   reference and mutating it corrupts the entry for other requests.
4. `components/mobile-home.tsx` — `TopPros` takes the flag and renders
   `"Top-rated pros near you"` or `"Top-rated pros"`. If you show a distance on
   the card, use `miles()` from `@urban-assist/utils` (this is a UK product —
   the codebase already uses miles, not km).
5. Haversine: the previous `browse-client.tsx` had a `haversineKm` helper; it
   was removed in the Stage-B rewrite. Recover it from git history rather than
   writing a new one, or put it in `packages/utils` if you want it shared.

Desktop uses `WhyUs`/`Testimonials` and does not render `TopPros` — this is a
mobile-only surface. Do not go looking for a desktop equivalent.

### Verification

- Signed out → heading reads "Top-rated pros", no distance shown.
- Signed in as `919876543210` (OTP `123456`), which has an address with
  coordinates → heading reads "near you", order changes.
- **Cache safety, the one that matters:** load `/` as user A with a location,
  then immediately as an anonymous visitor. The anonymous visitor must see the
  unsorted, unlabelled version. If they see A's ordering, the location leaked
  into `unstable_cache` and the implementation is wrong.
- Mobile home only renders under a **mobile user agent** — `isMobileUA()`
  (`apps/customer/lib/device.ts`) is read server-side in
  `app/(dashboard)/page.tsx:59`. Resizing a desktop browser to 390px renders the
  **desktop** tree and verifies nothing.

---

## Task B — remove the saved-professionals UI

**`favorites` has no write path anywhere in the repo.** Two surfaces read it:

- `app/(dashboard)/saved/page.tsx:25` — the `?tab=providers` tab
- `app/(dashboard)/account/account-client.tsx:183` — the "Saved & favourites"
  subview (nav entries at `:759` and `:903`, render at `:503-505`, `:701`, `:807`)

There is no `.insert(...)` into `favorites` in `apps/customer`, `apps/provider`
or `apps/admin`. The table holds **0 rows**. Nothing can ever appear in either
surface. This is dead UI for a feature that was never built — not a feature
that is merely unused.

It also promises something the product does not do: customers book a service
and matching assigns the professional (`app/(dashboard)/book/[serviceId]/page.tsx:21`).

### Do

1. `/saved` becomes promos only. Remove the tab switcher, the providers branch
   and its query. Update the heading and subtitle — currently *"Saved & offers"*
   / *"Manage your favourite professionals and active promotions."* Something
   like "Offers" / "Your active promo codes" is accurate. Keep `?tab=promos`
   working as a redirect or ignore the param; do not 404 an existing URL.
2. Remove the `favorites` nav item, subview and query from `account-client.tsx`
   (all six line references above). Watch the mobile tree — `activeMobileView`
   at `:807` is separate from the desktop `activeTab` at `:701`; both need it.
3. Add an `EmptyState` to `/saved` when there are no live promo codes. It has
   none today and the plan for that surface has been outstanding.
4. **Leave the `favorites` table and its RLS alone.** No migration. Dropping a
   table to tidy up UI is a bigger, riskier change than it looks, and the table
   is harmless while unreferenced.

### Do NOT

Do not "fix" this by building the write path — a favourite button on the
provider profile. That is a real feature with a product decision behind it
(see below), not a cleanup, and it is out of scope here.

### Verification

- `/saved` and `/saved?tab=providers` both render the promos view, no crash.
- `/account` shows no "Saved & favourites" entry on mobile or desktop.
- `grep -rn "favorites" apps/` returns only `packages/db/src/types/generated.ts`.

---

## Out of scope

- Dropping the `favorites` table.
- Any change to `/browse`, the booking flow, or `preferred_provider_id`.
- Provider or admin apps.

## Worth doing next, deliberately not here

The session that produced this plan wired `?pro=` through the provider profile
into `preferred_provider_id`, which `rankCandidates`
(`packages/domain/src/matching/services/matching-engine.ts:108`) honours as a
soft signal. That makes a *real* saved-pros feature coherent for the first
time: favourite a pro, and future bookings pre-fill the existing "Prefer X"
soft-request checkbox. It needs a product decision on what favouriting
promises, and a write path. Spec it separately rather than smuggling it into
this cleanup.
