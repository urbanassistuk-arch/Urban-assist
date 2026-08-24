# Plan: cut the last provider-first booking path, plus two small fixes

Handoff document. Three independent tasks, three commits. Task 1 is a product
correction; tasks 2 and 3 are small and unrelated to it.

Branch off `feat/mobile-conformance-service-first-browse`.

## Ground rules

- **Palette v2 is frozen.** Tokens only. Primary CTA is Ember fill with Ink
  text (`text-on-accent`); `text-white` on accent is banned at 2.8:1.
- **Honest V1** (`docs/uc-reference/GAP-MATRIX.md` §0.2): surfaces hide rather
  than fabricate. Never invent counts, distances, ratings or claims.
- Motion is CSS/`Reveal` only; framer-motion stays quarantined.
- Run after each task: `pnpm -r typecheck && pnpm test && pnpm design:lint`,
  then `pnpm --filter @urban-assist/customer build`.
- **`next build` needs Node 22.** System Node 25 crashes it. Use the portable
  Node 22 and `NODE_OPTIONS=--max-old-space-size=6144`.
- Mobile home renders only under a **mobile user agent** — `isMobileUA()`
  (`apps/customer/lib/device.ts`) is read server-side at
  `app/(dashboard)/page.tsx:59`. Resizing a desktop browser to 390px renders the
  **desktop** tree and verifies nothing.

---

## Task 1 — the provider profile still sells provider-first booking

`/browse` was converted to a service catalogue, which removed most of the
provider-first funnel. One path survived, and it is the one on the mobile home
screen:

```
mobile home → "Top-rated pros" card → /providers/:id → "Book service" → /book/{sku}?pro=
```

Verified by grep — this is now the **only** customer-facing link into a provider
profile, and the profile holds the **only** two emitters of `?pro=`:

| Site | What it is |
|---|---|
| `components/mobile-home.tsx:268` | `href={`/providers/${pro.id}`}` — the TopPros card |
| `components/services/provider-profile-client.tsx:158` | "Book service" → `/book/{sku}?pro=` (desktop) |
| `components/services/provider-profile-client.tsx:233` | same (mobile) |

### The page argues with itself

`provider-profile-client.tsx:143-145` states the model plainly:

> "You book the service; we match an available vetted professional for your slot."

and `:156-162` puts a **"Book service"** button on every row of that specific
pro's profile, eleven lines below. The sentence says the customer does not
choose the pro; the button says they do. Booking from a pro's page reads as
booking *that pro* no matter what `?pro=` does underneath — and underneath it is
only a soft signal that `rankCandidates`
(`packages/domain/src/matching/services/matching-engine.ts:108`) may ignore.

### Decision

**Keep the profile as trust content. Remove booking from it.** The profile is
the strongest trust surface in the app — a real, named, rated, vetted person
with reviews — and it should stay reachable. What must go is the implication
that the customer picks who turns up.

The services list becomes informational and routes to the **service**, not to a
booking with this pro. That keeps a real next action on the page (no dead end)
while making the pro→service relationship read as "this is what they cover".

### Steps

1. **`app/(dashboard)/providers/[id]/page.tsx`** — the query currently selects
   `id, sku_id, title, price_pence, duration_mins` from `provider_services`.
   Reduce it to `sku_id` only, and resolve the rest from the catalogue:
   `getAllServices()` in `apps/customer/lib/catalog.ts` returns every SKU with
   `name`, `slug`, `minPricePence`, `durationMins`, `categorySlug` and
   `subcategorySlug`. Match the pro's `sku_id`s against it. This costs no extra
   query — the catalogue tree is already cached and shared — and it drops one
   more customer-facing read of the legacy `provider_services` display columns.
   Skip rows whose `sku_id` is null or resolves to nothing.
2. **`components/services/provider-profile-client.tsx`** — change the
   `ServiceItem` prop shape to carry the catalogue fields, and replace both
   "Book service" links (`:158`, `:233`) with a link to the service detail page:
   `/services/{categorySlug}/{subcategorySlug}/{slug}`. Label it for what it is
   — "View service" or similar, not "Book". Show `From {pence(minPricePence)}`
   using `pence` from `@urban-assist/lib`; the catalogue price is the one
   checkout actually charges.
3. **Delete the `?pro=` plumbing** — with both emitters gone it is dead code,
   and unreachable UI is exactly the class of bug that the `favorites` cleanup
   just removed. Remove:
   - `app/(dashboard)/book/[serviceId]/page.tsx` — the `searchParams.pro`
     lookup, the `requestedProvider` resolution and the prop (`:102-126`, `:142`).
     Keep `searchParams` in the signature only if something else needs it;
     otherwise drop it.
   - `app/(dashboard)/book/[serviceId]/book-flow.tsx` — the `requestedProvider`
     prop, `preferredPro`/`preferredProSource`, and the conditional label. The
     block reverts to keying off `previousProvider` alone.

   **`preferred_provider_id` stays alive and honest**: the "Prefer {name} from
   last time" checkbox still sets it, sourced from a real completed booking in
   the same category. That is a preference the customer has actually earned.
4. **Update the two stale comments** that describe the removed path:
   `book/[serviceId]/page.tsx:102-107` and `browse/page.tsx:22-23`.

### Do NOT

- Do not remove the "Top-rated pros" rail or the profile route. They are trust
  content and the rail is the only way to reach a profile.
- Do not relabel "Book service" to something like "Request this pro" and keep
  `?pro=`. That keeps the profile→booking funnel shape and puts a
  choice-flavoured CTA on the page whose whole point is that the customer does
  not choose. If you think this is the better product, stop and raise it rather
  than implementing it.
- Do not touch `/browse`, the catalogue, or the matching engine.

### Verification

- `grep -rn "pro=" apps/customer --include=*.tsx --include=*.ts` returns nothing
  outside build output.
- From the mobile home under an iPhone UA: tap a Top-rated pros card → the
  profile renders with reviews and vetting → the services list links to
  `/services/.../...` and there is no booking action on the page.
- The booking wizard still shows "Prefer {name} from last time" for a customer
  with a completed booking in that category, and still submits
  `preferred_provider_id`.
- Demo login: `447700900003` / OTP `123456` (UK, has a London address).

---

## Task 2 — `/saved` prints US-format dates

`app/(dashboard)/saved/page.tsx:48` renders

```tsx
Expires {new Date(promo.expires_at).toLocaleDateString()}
```

With no locale argument this follows the runtime's locale, which renders
`4/10/2026` — month-first — in a UK-only product. This is **pre-existing**, not
introduced by the `/saved` rewrite, but that rewrite touched the file and left
it, and `account-client.tsx:502` formats **the same `promo.expires_at`** with
`ukDate(...)`. Two surfaces, one field, two formats.

**Fix:** import `ukDate` from `@urban-assist/lib` (it re-exports
`packages/utils/src/format.ts:15`) and use it, matching `account-client.tsx`.

While you are in the file: `await props.searchParams;` on line 10 awaits and
discards. If nothing reads the param, drop `searchParams` from the props type
entirely — `/saved?tab=providers` must still render without error, which it
will, since unknown query params are simply ignored.

**Verify:** `/saved` shows `10/04/2026` (or the `ukDate` house format) and
matches what `/account` → Promos shows for the same code.

---

## Task 3 — the distance sort has never actually run

`app/(dashboard)/page.tsx` sorts `topPros` by distance when the customer has
coordinates. The label logic is verified in-browser, but **the comparator has
never reordered anything**: `fetchTopPros` requires `rating_count > 0` and only
one provider currently qualifies, so the rail holds a single card. A one-element
sort proves nothing, and seeding a second reviewed provider to test it would be
fabricating trust data.

Test the logic directly instead.

**Steps:**

1. Extract the comparator out of the page into `apps/customer/lib/top-pros.ts`:

   ```ts
   export function sortProsByDistance(
     pros: HomepagePro[],
     location: { lat: number; lng: number } | null,
   ): HomepagePro[]
   ```

   Same behaviour as today: return the input unchanged when `location` is null;
   otherwise return a **new** array sorted by distance, then `ratingAvg` desc,
   then `ratingCount` desc, with pros that have no `location` last. Keep using
   `haversineKm` from `@urban-assist/utils` — do not write a second copy.
2. `page.tsx` calls it. The page keeps ownership of the `nearYou` flag.
3. Add `apps/customer/lib/top-pros.test.ts` (vitest, matching the 13 existing
   `apps/customer/lib/*.test.ts`) covering:
   - null location → array returned unchanged;
   - three pros at different distances → nearest first;
   - equal distance → higher `ratingAvg` wins, then higher `ratingCount`;
   - a pro with no `location` sorts last;
   - **the input array is not mutated.** This is the important one: the page
     sorts data that came out of `unstable_cache`, and mutating it in place
     would corrupt the cached entry for every other visitor. The current code
     copies with `[...data.topPros]`; this test is what stops that regressing.

**Verify:** `pnpm test` — 295 passing today, so expect 300+.

---

## Out of scope

- Removing the Top-rated pros rail or the `/providers/:id` route.
- Any change to `/browse`, the catalogue, matching, or the `favorites` table.
- Provider and admin apps.
- Backfilling coordinates on existing addresses.

## Context worth having

`/browse` was rebuilt in the previous branch to list services rather than
provider listings, which removed a class of bug: duplicate cards per provider,
`/hr` prices that contradicted flat checkout pricing, a counter that said
"providers" under a heading that said "services", and unvetted accounts being
publicly listed. Task 1 closes the last remaining entry into that old model.
