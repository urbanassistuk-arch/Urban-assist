# Cart state machine → apps/customer (plan, 2026-10-30)

Source spec: `docs/reverse-engineering/checkout-and-booking/cart-state-machine.md`.
Depends on: `supabase/migrations/20261030120000_catalogue_variants_addons.sql` (LIVE 2026-10-30)
(authored, dry-run passed against live 2026-10-30, rolled back, NOT applied) and
`packages/domain/src/catalogue.ts` (`linePrice`, `SkuVariant`, `SkuAddOn`).

## Where we are today

`apps/customer/components/cart-context.tsx` is already a small cart machine:

- One primary SKU (`cart`) plus up to 10 extra same-category SKUs (`addons`), saved
  in localStorage under `ua_cart_v5`.
- `addToCart` re-reads the price from `service_skus`. A different primary silently
  wipes the extras.
- `addAddon` silently returns `false` when the category differs.
- Server is the price authority: `createBooking` re-reads `addonSkuIds` from
  `service_skus`, and `/api/quote` + `/api/bookings` take IDs only.
- Booking success clears the cart (`book-flow.tsx:142`).

**Naming collision.** Today's "addons" are extra SKUs. Catalogue L4 "add-ons" are
per-SKU extras (`service_sku_addons`). The cart rename below removes the overlap.

## Spec states → what we build

| UC state | Decision | Why |
|---|---|---|
| `EMPTY` / `ACTIVE` | Derived (`lines.length`), no state field | Nothing to store |
| `MUTATING` | Drop | localStorage writes are synchronous; no SQLite transaction |
| `CATEGORY_CONFLICT` | **Build**: "Replace cart?" dialog | Today a different category silently wipes or ignores the item. Real UX bug |
| `VALIDATING_GUARDRAILS` (min order) | Skip | No minimum order value in our schema (category-level gap from step 2). Add a `service_categories.min_order_pence` column + one guard when wanted |
| `SYNCING_REMOTE` / persistent cart | Skip | No cross-device cart need. Server reprices at quote/book anyway. Add when logged-in carts must follow the user |
| `CHECKOUT_INITIATED` (draft order, inventory hold) | Skip | No slot inventory exists; assignment is via offers |
| `ORDER_LOCKED` | Exists | Booking success clears the cart |

## Changes, in order

1. ~~Apply the migration~~ **DONE 2026-10-30**: applied live via `execute_sql` in one
   transaction with a manual `schema_migrations` row. `generated.ts` regenerated from
   MCP `generate_typescript_types` (the CLI can't reach the project). `SkuVariant` and
   `SkuAddOn` are now `Row<>` aliases. All 11 workspace typechecks pass.

2. **Catalogue read.** In `apps/customer/lib/catalog.ts`, fetch `service_sku_variants`
   and `service_sku_addons` (`is_active` filtered in code, same deploy-order guard as
   subcategories) and hang them on `ServiceItem` as `variants?` / `addOns?`.

3. **Pure reducer: `apps/customer/lib/cart-machine.ts`** (+ one vitest file).
   - State: `{ categoryId, lines: Line[], pending?: Line }`, where
     `Line = { skuId, variantId?, addOns: { addOnId, quantity }[], display }`.
     `display` holds a title/price snapshot for UI only; it is never sent to the server.
   - Events:
     - `ADD_LINE`: a different category sets `pending` (this is `CATEGORY_CONFLICT`).
     - `CONFIRM_REPLACE` / `DISMISS_REPLACE`
     - `REMOVE_LINE`
     - `SET_VARIANT`
     - `SET_ADDON_QTY`: clamped by `max_quantity`; reuse `linePrice` for the totals.
     - `CLEAR`
   - Line identity is `(skuId, variantId)`, the same as the new `booking_items`
     unique key.
   - Cap: 10 lines, matching the API.

4. **`cart-context.tsx` becomes a thin wrapper** around `useReducer(cartMachine)`.
   - Key `ua_cart_v6`. Read `ua_cart_v5` once and map `cart` + `addons` to lines
     with no variant or add-ons, then delete it.
   - Keep the exported names the UI uses (`useCart`, `cartSubtotalPence`,
     `cartDurationMins`) so call sites move gradually.
   - `pending` drives a "Replace cart items?" dialog using the existing ui-kit
     dialog. No new dependency.

5. **API + domain.**
   - `/api/quote` and `/api/bookings` zod schemas accept
     `lines: [{ sku_id, variant_id?, addons: [{ addon_id, quantity }] }]`. Keep
     `service_sku_id` + `addon_sku_ids` working for one release; old tabs hold v5 carts.
   - `createBooking` and the quote share one resolver. It loads the SKU, variant
     and add-on rows from the DB, rejects any variant or add-on whose `sku_id`
     doesn't match or that is inactive, and prices each line with `linePrice`
     (which throws on forged quantities). It writes `booking_items.variant_id`
     and the `addons` snapshot.
   - `pricing_modifiers`, promo and VAT keep applying to the summed net subtotal.
     That code path is unchanged.

6. **UI.**
   - Variant picker (radio group) and add-on steppers on the SKU detail sheet,
     shown only when the SKU has rows.
   - Cart and booking summaries list variant names and add-on lines.
   - Provider and admin booking views read `booking_items.addons`.

## Checks

- `cart-machine.test.ts`: conflict → confirm/dismiss, v5 migration, quantity clamp.
- Domain test: the resolver rejects a cross-SKU `variant_id` and a forged quantity.
- E2E: book a SKU with variant + add-on; receipt matches quote.

Before coding UI: Next 16 (not 14). Read `node_modules/next/dist/docs/` per
`apps/customer/AGENTS.md`.
