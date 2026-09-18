# Admin dashboard audit — 2026-09-18

Scope: every page under `apps/admin/app/(app)`, every `apps/admin/app/api/**` route, `apps/admin/lib/*`, and the
`packages/domain/src/admin` functions the admin app calls. Trigger: two "badge says N, page says empty" bugs
(chef requests: stale FK hint; KYC queue: `profiles.email` read through the session client).

Method:
- 114 distinct `(table, select)` strings + 14 RPCs extracted mechanically and executed against the live project
  (`xouanfmyieodnqmmkuxi`) with the service-role key, and again as the admin user's `authenticated` session.
- RPC names/arg names/EXECUTE grants checked in `pg_proc`; RLS row visibility compared postgres vs authenticated.
- Three code reviewers (money/metrics, ops, auth/support/settings) verified every claim against
  `packages/db/src/types/generated.ts` and the newest migration defining each function.

Authenticated-role facts that drive most findings (all live-confirmed):
- `profiles`: SELECT granted only on non-PII columns (no `email`); `select('*')` or any `email` column → `42501`.
- `addresses`: admin session sees **0 rows** (owner + serving-provider policies only, no admin policy).
- `bookings` / `support_tickets` / `payments`: admin read policies are per-permission (`manage_bookings`,
  `manage_tickets`, `manage_payments`) — a session-client read returns zeros for roles without that permission.
- Every admin RPC except `wallet_balance` is EXECUTE-granted to `service_role` only.

Legend: **S** = session client (`getSupabaseServer()`), **SR** = service role (`createServiceRole()` /
`requireAdmin*`). "Swallowed" = `const { data } = …` with `error` discarded, empty state rendered.

## HIGH — broken today for every admin (or super admin)

| # | file:line | defect | evidence |
|---|---|---|---|
| H1 | `app/(app)/tickets/[id]/page.tsx:14-25` | Every ticket detail 404s. **S** client selects `customer:profiles!support_tickets_raised_by_fkey(*)`; `*` includes `email` → 42501 → `notFound()`. Also `:44-49` provider `profiles.select('*')` 42501 (swallowed), `:36-41` `address:addresses(*)` always null (RLS), `:52-60` payments null for `support_agent` so refund button says "No card payment". | live: 42501 on that select as authenticated |
| H2 | `app/(app)/search/page.tsx:47,61-65,74` | Global search never finds people: **S** select of `email, phone` → 42501, swallowed → "(0) No matches". Address-match bookings always 0 (addresses RLS). Bookings/payments/tickets silently role-scoped. | live: 42501; `addresses` count 0 as authenticated |
| H3 | `app/(app)/page.tsx:97` | Home "Today's exceptions" tickets never render: `raiser:profiles(full_name)` is ambiguous (2 FKs) → `PGRST201`, swallowed. Fix hint `profiles!support_tickets_raised_by_fkey`. | live: PGRST201 with both clients |
| H4 | `app/(app)/page.tsx:115` | Home "recent activity" always empty: `bookings.updated_at` does not exist → `42703`, swallowed. | live: 42703 |
| H5 | `app/(app)/page.tsx:52,86-118` | Home reads bookings/tickets/payments through **S** while `adminDb` (SR) exists 1 line below; non-super roles get 0 pending, £0 GMV, 0 tickets. All `.error` discarded. | RLS policies 0015:27-39, 202608170001:99-103 |
| H6 | `lib/admin-training.ts:119-124` | Quiz fail-rate alerts can never fire: table `quiz_attempts` does not exist (real: `provider_training_quiz_attempts`), error swallowed → `quizAttempts` null. | live: PGRST205 |
| H7 | `app/api/staff/route.ts:167-190` | Inviting an admin always fails `admin_profile_not_found` and deletes the auth user: `handle_new_user` writes role `provider`/`customer` only; `set_admin_user_roles` requires `profiles.role='admin'`. Nothing promotes the role. | live function bodies confirmed |
| H8 | `app/(app)/promotions/page.tsx:80-88,261` | Fixed "£ off" promo stores the raw form integer in `discount_value` (pence). Admin types `10` → 10p discount; ledger shows "£0.10 off". No ×100 anywhere. | 0001_schema.sql:132; pricing-service.ts:54 |
| H9 | `app/(app)/tickets/[id]/ticket-client.tsx:316` vs `app/api/tickets/[id]/route.ts:26` | Status dropdown offers "Open" but PATCH schema is `enum(['in_review','resolved','closed'])` → reopening a ticket always fails. | both files |
| H10 | `app/api/tickets/route.ts`, `app/api/tickets/[id]/route.ts` GET, `app/api/providers/route.ts` → `packages/domain/src/admin/services/admin-service.ts:107,171,184` | Dead endpoints: domain `listProviders`/`listTickets`/`getTicket` run on the **S** db and select `email` → 42501 → 400/404 on every call. No UI caller. `/api/bookings` GET works but is also uncalled. | live sweep |

## MED — wrong for some roles, or fails silently

| # | file:line | defect |
|---|---|---|
| M1 | `app/(app)/customers/[customerId]/page.tsx:42` vs `:134` | Page gated `can_manage_users` (support) but `grantCredit` action needs `can_manage_payments` (finance) → support agents see the form, submit throws unhandled `forbidden`. |
| M2 | `app/(app)/customers/[customerId]/page.tsx:71-84` | `wallet_ledger.insert` result unchecked; audit row `WALLET_GRANT` written regardless → audit says granted, ledger unchanged. |
| M3 | `app/(app)/bookings/page.tsx:31`, `bookings/[bookingId]/page.tsx:28` | Gated `requireAdminRole()` (any role) but render Assign/Reassign whose backends need `can_manage_bookings` → bare "forbidden" / error page for non-ops roles. |
| M4 | `app/api/tickets/[id]/actions/route.ts:106-167` | Refund: Stripe refund executes first; later Firebase/insert/audit failures 500 with refund issued and no DB record. `payments.update`, `analytics_events.insert`, audit RPC results unread. |
| M5 | `app/(app)/tickets/page.tsx:15-23` | **S** client, no permission gate; RLS `manage_tickets` → ops/finance/analyst see "No support tickets yet." Error swallowed. |
| M6 | `app/(app)/staff/page.tsx:46-48` | `setIsSuperAdmin(response.ok)`: any 400 from `/api/staff` (route maps every thrown error to 400) shows "Access denied" to a real super admin. |
| M7 | `app/(app)/page.tsx:88-95` + `lib/aggregate-dashboard-stats.ts:40-44` | Dashboard KYC tile/table filter `role=provider & kyc_status=pending` only; badge and /kyc also require `registration_completed` + a document → tile disagrees with badge, lists abandoned signups. |
| M8 | `app/(app)/page.tsx:142-191`, `lib/aggregate-dashboard-stats.ts:81` | Redis `admin:dashboard:stats` has no TTL and no freshness check; cron writes 03:00; hero GMV/active jobs/open tickets show the 03:00 snapshot all day, fresh values discarded. |
| M9 | `lib/admin-providers.ts:86-112` | Providers directory hard-caps at 50, `count: providers.length` → "50 registered" forever, no pager; error swallowed. |
| M10 | `app/(app)/scheduling/page.tsx:233,322` vs `lib/admin-scheduling.ts:38` | Demand bucketed by Europe/London hour, grid labelled "UTC hours", times printed `timeZone:'UTC'` → off by one during BST. `todayYmd` is UTC while /bookings uses London. |
| M11 | `lib/admin-training.ts:34,104,269`, `lib/admin-providers.ts:190` | Whole-table `provider_training_completions` reads with no limit; PostgREST 1000-row default cap → providers flagged "Training incomplete" once >1000 completions. Latent. |
| M12 | `app/(app)/services/[subcategoryId]/page.tsx:144-145` | `updateSku` ignores UPDATE result, then writes `SKU_UPDATE` audit as if applied. |
| M13 | `app/(app)/pricing/page.tsx:185-202` | `commission_rules`/`service_categories` errors swallowed → every row renders 0 %, and Save from that state writes 0 bps live. |
| M14 | `app/(app)/analytics/page.tsx:102-118` | RPC + trend + breakdown errors swallowed → all-zero KPIs. |
| M15 | Swallowed-error empties (same class as the chef/KYC bugs): `scheduling/page.tsx:110-135,177`; `bookings/[bookingId]/page.tsx:36-62`; `providers/[providerId]` via `lib/admin-providers.ts:264-343` (7 of 9 reads); `providers/[providerId]/training` via `lib/admin-training.ts:342-370`; `customers/page.tsx:73`; `ratings/page.tsx:43-49`; `training/page.tsx:84-90`; `promotions/page.tsx:133-146`; `services/page.tsx:61-76`; `tickets/[id]/page.tsx:77-116`; `layout.tsx:41-64` (badge `count ?? 0`). |
| M16 | `app/api/tickets/[id]/actions/route.ts:172` | The `credit` action grants wallet money on `can_manage_tickets` alone, so a support agent can move funds without the payments permission. Pre-existing, not introduced by the 2026-09-18 fixes, which gated only the `refund` branch. |
| M17 | `packages/domain/src/admin/services/admin-service.ts:143-145` | Moving a ticket to `in_review` leaves `resolved_at` set, so a re-opened-for-review ticket still reads as resolved in reporting. `open` now clears it; `in_review` does not. |

## LOW

| # | file:line | defect |
|---|---|---|
| L1 | `app/(app)/page.tsx:108-113` | "Today's exceptions" bookings have no date filter → all-time cancelled/disputed. |
| L2 | `app/(app)/page.tsx:55-58`, `lib/aggregate-dashboard-stats.ts:11-16` | "Today" uses server-local (UTC) while /bookings links use `todayLondonIso()`. |
| L3 | `app/(app)/analytics/page.tsx:208-229` | Section titled "Revenue" shows GMV; platform revenue = commission (only `get_admin_financial_dashboard` computes it). |
| L4 | `lib/admin-promo-analytics.ts:41-53` | "Est. discount given" reverse-engineered although `bookings.discount_pence` exists; fixed branch never clamps. |
| L5 | `lib/aggregate-dashboard-stats.ts:26-49`, `page.tsx:106-107` | Row-returning sums with no limit → PostgREST cap truncates GMV. |
| L6 | `app/api/financials/payout/route.ts:76-82` | Audit `PAYOUT_BATCH_TRIGGER` logs `p_entity_id = admin's own id`. |
| L7 | `app/(app)/actions.ts:18` vs `page.tsx:201` | Sync button shown to all roles, action needs `can_manage_bookings`. |
| L8 | `app/(app)/services/page.tsx:69,95,138` | "N services" counts include inactive SKUs. |
| L9 | `app/api/cron/aggregate/route.ts:26` | Bearer secret compared with `!==` (not constant-time). |
| L10 | `app/api/auth/password/route.ts:79-92` | Audit try/catch never fires: `rpc()` returns `{error}`, never throws. |
| L11 | `app/api/audit/export/route.ts:83-85`, `audit/page.tsx:23-33` | `actor` passed unvalidated to a `uuid` RPC arg → 403 / error boundary instead of 400. |
| L12 | `app/login/page.tsx:73` | Ignores middleware's `?redirect=` and `?error=mfa_required|admin_access_required`. |
| L13 | `app/(app)/settings/page.tsx:39-44` | Integrations tile shown to all; page throws for non-super → generic error boundary. |
| L14 | `app/api/auth/logout/route.ts:7` | 307 redirect preserves POST → browser re-POSTs /login. Test pins 307. |
| L15 | `app/api/auth/login/route.ts:49-77` | Challenge/enrol failure returns 500 but leaves aal1 cookie set. |
| L16 | `app/(app)/bookings/page.tsx:186-189` | "No bookings yet." shown even when a filter produced the empty result. |
| L17 | `customers/[customerId]/page.tsx:142-149`, `providers/[providerId]/page.tsx:30-35`, `providers/[providerId]/training/page.tsx:29-34` | DB errors / `forbidden` converted to `notFound()`. |
| L18 | `app/(app)/training/page.tsx:56-61` | `toggleGating`: `if (error) return;` — silent no-op. |
| L19 | `lib/admin-bookings.ts:330-384` | `getAdminBooking`, `getBookingFilterOptions` have no callers. |
| L20 | `app/api/bookings/export/route.ts:24,71-74` | Non-auth failures returned as 403; silent 10,000-row truncation. |
| L21 | `lib/admin-providers.ts:136-161`, `customers/page.tsx:41`, `scheduling/page.tsx:115-121` | `.limit(2000/500/100)` filters silently drop matches beyond cap. |
| L22 | `lib/admin-providers.ts:306-309` | "Disputes" counts every ticket on the provider's bookings incl. resolved and admin-opened `quality_review`. |
| L23 | `bookings/[bookingId]/page.tsx:38,111` | Customer email+phone shown to every admin role; /customers restricts to `can_manage_users`. |
| L24 | `app/api/staff/route.ts:114` (staff page) | Invite failure does `response.json()` without catch. |

## Verified clean

- All 14 RPCs exist with matching argument names; every call site with a non-`p_*` key passes it inside `p_context`.
- 109/114 select strings return against the live schema with the service role; the 5 failures are H3, H4, H6 plus two
  parser artefacts (pricing modifiers, SKU list) that pass when tested with the real string.
- All FK hints other than H3 name real constraints (`bookings_*`, `booking_status_logs_*`, `provider_admin_notes_*`,
  `provider_services_provider_id_fkey`, `support_tickets_*`, `admin_user_roles_user_id_fkey`, `audit_log_actor_id_fkey`).
- Every API route is gated (requireAdmin*/domain requirePermission with aal2, cron secret, deliberately-open
  monitoring/csp with caps); middleware matcher covers every `(app)` route; no handler trusts bare `getUser()`.
- Every nav/`href`/`fetch()` resolves to an existing route and method; badge filters for KYC and chef match their pages.
- Money elsewhere: `pence()` divides by 100; SKU £→pence via `toPence`; commission bps symmetric; financial dashboard
  platform revenue = commission (20260826121108).
- Training gating and assignment ranking consume exactly what the RPCs return; `get_assignment_candidates` calls
  `provider_is_training_eligible` live.

## Already fixed in this working tree (uncommitted)

- Chef requests list/detail: `profiles!chef_bookings_customer_id_fkey` → `profiles(...)` (single FK).
- KYC queue/detail + `/api/kyc*`: permission check on the session client, reads on service role
  (`listPendingKyc(db, reader)`, `getProviderKyc(db, id, reader)`).
