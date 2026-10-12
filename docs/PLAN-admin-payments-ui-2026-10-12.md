# PLAN — Admin payments + bookings ops UI (PR8 of the admin 16-module plan)

Executor: Codex. Scope: UI only. The data layer shipped in PR7 (`feat/admin-pr7-payments-ops`). Do not add SQL, RPCs, or new dependencies.

## Goal

Finance can see every transaction (including failed charges and partial refunds), refund from a booking without opening a ticket, and hold/release a payout. Ops can override a booking's status or reschedule it, with the reason recorded.

## Reuse (do not reinvent)

| Need | Use |
|---|---|
| Transactions data | `listAdminPayments(db, filters, paging)`, `readPaymentFilters(searchParams)`, `readPaymentPaging(searchParams)` in `apps/admin/lib/admin-payments.ts`. Rows carry `display_status` (`refunded` / `partially_refunded` / raw status) and customer/provider/category names. Same `{ page, pageCount, count }` shape as bookings. |
| Paging | `apps/admin/components/pager.tsx` `Pager` + the URL-param recipe in `docs/PLAN-admin-bookings-pagination-2026-10-07.md` (`withParams` in `lib/admin-bookings.ts`). Page sizes 25/50/100. |
| Breakdown | `getBookingCommissionBreakdown(db, bookingId)` → price, discount, VAT, commission bps, platform/provider pence, refunded pence, payment + payout status, hold. |
| Actions (client `fetch`, same pattern as `providers/[providerId]/provider-operations.tsx`) | `POST /api/payments/[bookingId]/refund` `{ amount_pence?, reason, cancel_booking? }` (can_manage_payments) · `POST /api/bookings/[id]/status` `{ status: 'cancelled' \| 'completed' \| 'disputed', reason }` (can_manage_bookings) · `POST /api/bookings/[id]/reschedule` `{ scheduled_at: ISO, reason }` · `POST /api/bookings/[id]/payout-hold` `{ hold: boolean, reason }` (can_manage_payments). All return `{ error }` with 400/404/409 on refusal; 409 messages name the reason (`cannot_move_completed_to_cancelled`, `provider_unavailable_at_that_time`, `status_changed_concurrently`). |
| Legal transitions for the UI | `ADMIN_STATUS_TRANSITIONS`, `canAdminTransition(from, to)`, `RESCHEDULABLE_BY_ADMIN` in `lib/admin-booking-ops.ts` — only offer buttons the table allows. |
| Exports | `GET /api/payments/export?…same filters`, `/api/payouts/export?status&from&to&provider`, `/api/refunds/export?from&to`. |
| Permissions to gate buttons | `permissionsFromRoles(roles).can_manage_payments` / `.can_manage_bookings` from `requireAdminRole()`'s `roles` (gate the ACTION server-side too — the routes already do; the UI only hides). |
| Layout | `apps/admin/components/bento.tsx` (`TableTile`, `StatTile`, `StatusChip` tones success/pending/danger/accent, `BentoEmpty`), `@urban-assist/ui` `Button`/`Input`/`Select`. |

## Build

### `/financials/transactions` (new page)
1. Filter bar (GET form): status select (pending/authorized/succeeded/failed/refunded), method, from/to date, "refunded only" checkbox, search (`q`: `pi_…` or booking code), customer/provider UUID (hidden unless present in URL — the detail pages link here with them).
2. `TableTile` rows: created, booking code (link `/bookings/[id]`), customer, provider, category, method, amount, refunded, `StatusChip` from `display_status` (`failed` → danger, `partially_refunded` → accent, `refunded` → pending, `succeeded` → success).
3. `Pager`; "Export CSV" link carrying the current query. Three `StatTile`s on top from the current page's count: total rows, failed, partially refunded (derive from the filtered list; no new RPC).
4. Link from `/financials` header ("All transactions") and from `nav-sections.ts` under Commerce.

### `/bookings/[bookingId]` (extend `bookings/[bookingId]/page.tsx`)
1. **Commission breakdown** tile: price, discount, VAT, commission %, platform, provider, refunded, payout status/amount, hold reason. Source: `getBookingCommissionBreakdown`.
2. **Action rail** (client component, `fetch` + `router.refresh()`):
   - Change status: select limited to `ADMIN_OVERRIDE_TARGETS` filtered by `canAdminTransition(booking.status, t)`, reason (min 3 chars) → `/status`.
   - Reschedule: `datetime-local` + reason, only when `RESCHEDULABLE_BY_ADMIN` includes the status → `/reschedule`. Show the 409 text verbatim on collision.
   - Refund: amount (blank = everything left) + reason + "also cancel" checkbox → `/refund`. Only render when the breakdown has a card payment and `can_manage_payments`.
   - Payout hold: toggle + reason → `/payout-hold`, `can_manage_payments` only.
3. Status history list already exists; append the new `ADMIN_STATUS_OVERRIDE` / `ADMIN_RESCHEDULE` rows' reasons (they are in `booking_status_logs.reason`).

### `/providers/[providerId]`
- "Payout history" `TableTile` from `payouts` where `provider_id` (status, amount, transfer id, created) + a hold indicator per booking (`bookings.payout_held_at`). Service role read, explicit columns.

## Guard rails
- Never `select('*')` on `payments`/`payouts`/`profiles`; name columns.
- Keep the refund button hidden unless `can_manage_payments`; the route enforces it anyway.
- Amounts are pence everywhere; format with the page's `money()` helper.
- Reschedule sends ISO with offset (`new Date(input).toISOString()`).

## Tests
- `apps/admin/lib/admin-transactions-view.test.ts` for any chip/tone or filter-URL helpers you add.
- Playwright `e2e/tests/admin.e2e.spec.ts`: "status override assigned → cancelled leaves an ADMIN_STATUS_OVERRIDE status log and a BOOKING_STATUS_OVERRIDE audit row" (use `createAssignedBooking` from `e2e/support/fixtures.ts`; mutating actions stay behind `E2E_ALLOW_MUTATING=1` per the existing convention). Refund stays unit-tested (Stripe test mode is not in CI).

## Acceptance
1. `/financials/transactions?status=failed` lists failed charges with a working pager and CSV export.
2. On a booking with a succeeded card payment, a £5 partial refund shows `partially_refunded`, the breakdown's refunded figure updates, and `/audit` has `REFUND_ISSUE`.
3. Status override from `assigned` to `cancelled` writes the status log, notifies customer + provider, and is refused (409, message shown) from `completed`.
4. Reschedule into a provider's existing slot is refused with `provider_unavailable_at_that_time`.
5. `pnpm --filter admin typecheck`, `lint` clean; `vitest run apps/admin` green.
