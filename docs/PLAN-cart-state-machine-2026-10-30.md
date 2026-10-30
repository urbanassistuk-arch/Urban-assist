# Cart state machine → apps/customer (2026-10-30, as built)

Source spec: `docs/reverse-engineering/checkout-and-booking/cart-state-machine.md`.
Depends on: `supabase/migrations/20261030120000_catalogue_variants_addons.sql`
(LIVE 2026-10-30) and `packages/domain/src/catalogue.ts`.

## Starting point

`apps/customer/components/cart-context.tsx` was already a small cart machine:

- One primary SKU (`cart`) plus up to 10 extra same-category SKUs (`addons`), saved
  in localStorage under `ua_cart_v5`.
- Picking a SKU from another category replaces the primary, with a
  "Replaced X — Undo" toast (`subcategory-client.tsx`).
- Server is the price authority: `createBooking` re-reads every SKU from the DB, and
  `/api/quote` + `/api/bookings` take IDs only.
- Booking success clears the cart.

**Naming.** The cart's `addons` are extra SKUs. Catalogue L4 add-ons are per-SKU
extras (`service_sku_addons`), carried on each cart item as `selection.addOns`.

## Spec states → decision

| UC state | Decision | Why |
|---|---|---|
| `EMPTY` / `ACTIVE` | Derived from `cart`, no state field | Nothing to store |
| `MUTATING` | Drop | localStorage writes are synchronous |
| `CATEGORY_CONFLICT` | Already covered | Replace + Undo toast beats a blocking dialog |
| `VALIDATING_GUARDRAILS` (min order) | Skip | No minimum order value in the schema. Add `service_categories.min_order_pence` + one guard when wanted |
| `SYNCING_REMOTE` / persistent cart | Skip | No cross-device cart need; server reprices at quote/book |
| `CHECKOUT_INITIATED` (draft order, inventory hold) | Skip | No slot inventory; assignment is via offers |
| `ORDER_LOCKED` | Exists | Booking success clears the cart |

No reducer rewrite and no `ua_cart_v6`: the only new cart data is an optional
`selection` per item, so existing v5 blobs stay valid.

## What was built

1. **Migration live + types.** Applied via `execute_sql` with a manual
   `schema_migrations` row. `generated.ts` came from MCP `generate_typescript_types`
   (the CLI can't reach the project).
2. **Domain** (`packages/domain/src/catalogue.ts`):
   - `resolveSelection()` prices one SKU line from DB rows. It throws
     `variant_not_found`, `addon_option_not_found` or `addon_option_invalid` for a
     variant or add-on that's missing, inactive, belongs to another SKU, is repeated,
     or exceeds `max_quantity`.
   - `bookingItemLabel()` renders a `booking_items` row as one readable line.
3. **Server pricing.**
   - `computeNetServicePrice` / `createBooking` take
     `selections: { [skuId]: { variantId, addOns } }` and re-price each line.
   - The delta flows into the subtotal before `pricing_modifiers`, promo and VAT.
   - `booking_items.variant_id` and the `addons` receipt are written. A variant is
     appended to the line name.
   - Customised single-item bookings now pass the summed duration.
4. **API.** `/api/quote` and `/api/bookings` accept an optional `selections` record.
   Validation is shared in `apps/customer/lib/booking-selections.ts` (UUIDs,
   quantity 0..20, at most 11 SKUs). The new error codes map to customer messages.
   Requests without `selections` behave exactly as before.
5. **Cart.**
   - `CartItem.selection` holds the picks plus display names.
   - `setSelection()` updates a line's picks.
   - `withLivePrice()` is the one display re-pricer, used by `addToCart` and the cart page.
   - `cartSelectionsPayload()` builds the IDs-only payload.
   - `cartItemLabel()` names what a line's price covers.
6. **UI.**
   - `components/services/sku-options.tsx`: variant radio group ("Standard" plus each
     variant) and extras steppers, shown on the booking wizard's first step when the
     SKU has options. Deep links work without a cart, and edits sync back to the cart
     when this SKU is its primary.
   - Cart page, sidebar, mobile summary, customer booking detail, provider job
     detail and admin booking page all show variant + extras.
   - `getCatalogTree` loads `variants` / `addOns` onto `ServiceItem` for future
     list-page use.

## Open

- Extras' (non-primary SKUs') options can't be edited in the UI yet. The payload and
  server already support them.
- No admin UI to create variants / add-ons yet; rows go in via SQL.
- E2E: book a SKU with variant + extras; check the receipt matches the quote.
  Needs a seeded variant row.
