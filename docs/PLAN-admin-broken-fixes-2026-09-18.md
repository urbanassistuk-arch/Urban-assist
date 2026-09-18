# PLAN — fix the broken admin features (audit 2026-09-18)

Source: `docs/AUDIT-admin-2026-09-18.md`. This plan covers only things that are **broken today** (the HIGH rows).
MED/LOW stay in the audit doc for a later pass.

Rules that apply to every item:
- Reads that touch `profiles` PII, `addresses`, or must be role-independent go through the service-role client,
  gated by `requireAdminPermission(...)` / `requireAdminRole()` (which return `{ db }` = service role).
- Never swallow `error` on a read the page depends on: `if (error) throw error;` so a failure is an error page,
  not a fake empty state.
- No migrations. Everything here is app code.
- Verification per PR = typecheck + the listed check. Local `next build` OOMs; CI builds.

## PR 1 — home dashboard (`apps/admin/app/(app)/page.tsx`)

Fixes H3, H4, H5 (and M7 tile filter while there, 2 lines).

1. Line 52-53: delete `const db = await getSupabaseServer();` and rename every `db.` in the `Promise.all` to
   `adminDb.` (the service-role client already created on the next line). The layout already enforces
   session + aal2 + admin membership for this page, so no permission regression.
2. Line 97: `raiser:profiles(full_name)` → `raiser:profiles!support_tickets_raised_by_fkey(full_name)`.
3. Lines 115-117: `select('id, short_code, status, updated_at').order('updated_at', …)` →
   `select('id, short_code, status, created_at').order('created_at', …)`. Rename the label in the JSX from
   "updated" to "created" if it says so.
4. Lines 88 and 90-95 (KYC tile + table): add `.eq('registration_completed', true)` and change the select to
   `'id, full_name, kyc_status, created_at, provider_documents!inner(id)'` so the tile equals the sidebar badge.
5. After the `Promise.all`, add one guard:
   `for (const r of [bookingsRes, providersRes, kycRes, ticketsRes, urgentRes, activeJobsRes, exceptionsRes, recentStatusRes]) if (r.error) throw r.error;`

Check: sign in as super admin, home renders open tickets and recent activity. Also run the audit sweep
select for line 97 and 115 (both returned errors before; must return rows now).

## PR 2 — ticket detail + search pages (H1, H2, H9)

`apps/admin/app/(app)/tickets/[id]/page.tsx`
1. Line 14: `const db = await getSupabaseServer();` → `const { db } = await requireAdminPermission('can_manage_tickets');`
   (import from `@/lib/admin-auth`). All existing reads (ticket, booking, address, provider profile, payments,
   queue, audit, analytics) now run on service role, so `profiles(*)`, `addresses(*)` and `payments` all resolve
   for every ticket role.
2. Line 18: replace `customer:profiles!support_tickets_raised_by_fkey(*)` with the columns the page uses
   (`id, full_name, email, phone`). Keep `*` off column-granted tables as a habit even on service role.
3. Line 45: `profiles.select('*')` → `select('id, full_name, email, phone, rating_avg')` (whatever the JSX reads).
4. Line 64: the separate `createServiceRole()` for staff rows can now reuse `db`.

`apps/admin/app/(app)/tickets/page.tsx` (M5, 1 line, same file family)
5. Line 15: `getSupabaseServer()` → `requireAdminPermission('can_manage_tickets')`. Add `if (error) throw error;`.

`apps/admin/app/(app)/search/page.tsx`
6. Line 47: `getSupabaseServer()` → `const { db } = await requireAdminRole();` (search is cross-domain; any admin
   role may search, per-section PII is already limited to name/email/phone which support/ops need). Every section
   now returns rows regardless of role, and the addresses join works.
7. After the `Promise.all`, `for (const r of [p, b, bAddr, t, pay, pr, sk]) if (r.error) throw r.error;`.

Ticket reopen (H9), pick ONE:
8a. Allow reopen: `apps/admin/app/api/tickets/[id]/route.ts:26` enum add `'open'`;
    `packages/domain/src/admin/services/admin-service.ts:196` widen the type to include `'open'` and add
    `if (status === 'open') patch.resolved_at = null;`.
8b. Or forbid reopen: delete `<option value="open">` at `ticket-client.tsx:316` and narrow the handler type.
Recommendation: 8a — support flows need reopen; the DB enum already contains `open`.

Check: open any ticket → renders with customer name, address card, payment; set status Open → 200.
Search a customer's name → appears under "Users & Providers"; search a postcode → bookings appear.

## PR 3 — training quiz table (H6)

`apps/admin/lib/admin-training.ts:120`: `.from('quiz_attempts')` → `.from('provider_training_quiz_attempts')`.
Columns `item_id, passed, created_at` exist (live-checked). Add `if (quizAttemptsRes.error) throw` — the
destructure on line 90 discards it; either rename to `*Res` objects or add a post-check loop like PR 1.

Check: `/training` renders; with the seed's failed attempts, the "quiz fail rate" alert appears when ≥ threshold.

## PR 4 — staff invite (H7)

`apps/admin/app/api/staff/route.ts`, between `createUser` (line 167) and the `set_admin_user_roles` RPC (line 178):

```ts
const { error: roleError } = await supabaseAdmin
  .from('profiles')
  .update({ role: 'admin', full_name })
  .eq('id', authUser.user.id);
if (roleError) {
  await supabaseAdmin.auth.admin.deleteUser(authUser.user.id);
  throw roleError;
}
```

`handle_new_user` runs synchronously in the same `createUser` call, so the profile row exists by the time this
update runs. `service_role` bypasses the profiles column grants. Do not change the trigger: it is shared with
customer/provider signup and memory says the seed depends on its name.

Check: invite a test admin from `/staff` → 200 with roles; `select role from profiles where id=…` = `admin`;
the new user can log in and complete TOTP enrolment. Delete the test user afterwards.

## PR 5 — promo fixed-amount value (H8)

`apps/admin/app/(app)/promotions/page.tsx`
1. Line 41: keep `discount_value: z.coerce.number()` but after parse, in the `else` branch (fixed), convert:
   `const discount_value = discount_type === 'fixed' ? Math.round(parsed.data.discount_value * 100) : parsed.data.discount_value;`
   and validate `parsed.data.discount_value` (pounds) instead: `> 0 && <= 100000`, allow 2 decimals.
2. Form label/placeholder for the fixed option must say "£" and the audit `p_context` logs pence.
3. Line 261 display is already `/100`; the customer app also treats it as pence (`pence(promo.discount_value)`),
   so nothing else changes.
4. Data: check the 2 live rows: `select code, discount_type, discount_value from promo_codes;` — any `fixed` row
   with a value that looks like pounds (e.g. 10) gets `update … set discount_value = discount_value * 100`.
   Owner decides per row; do it in the SQL editor, not a migration.

Check: create a £5 fixed promo → row stores 500, ledger shows "£5.00 off", customer checkout deducts £5.

## PR 6 — dead session-client API GETs (H10)

Delete: `apps/admin/app/api/tickets/route.ts` (GET), the GET handler in `apps/admin/app/api/tickets/[id]/route.ts`
(keep PATCH), `apps/admin/app/api/providers/route.ts`, `apps/admin/app/api/bookings/route.ts`. No UI calls them
(grep `fetch('/api/…` finds only PATCH/POST/export). Remove the now-unused domain exports `listBookings`,
`listProviders`, `listTickets`, `getTicket` if nothing else imports them (`grep -rn` in apps/ and packages/ first;
`getTicket` is mocked in `api/kyc/[id]/route.test.ts`-style tests — update those mocks).

Alternative if the owner wants the endpoints kept: change each route to
`const { db: reader } = await requireAdminPermission('can_manage_…'); await listX(sessionDb, …, reader)` with the
same `(db, reader = db)` pattern already used by `listPendingKyc`/`getProviderKyc`.

Check: typecheck + `pnpm --filter admin test` green; `apps/admin/.next/types/routes.d.ts` regenerates without them.

## Order and sizing

| PR | files | risk | est. diff |
|---|---|---|---|
| 1 home | 1 | low | ~15 lines |
| 2 tickets/search | 5 | low | ~25 lines |
| 3 training | 1 | none | 3 lines |
| 4 staff invite | 1 | low (auth admin) | 8 lines |
| 5 promo | 1 + 1 SQL | data fix needs owner eyes | ~10 lines |
| 6 dead GETs | 4 deletes + domain | none | negative |

PRs 1-3 can ship as one commit with the chef/KYC fixes already in the working tree (same bug class, same pattern).
4-6 separate.

## Not in this plan (MED, next pass)

Role/permission mismatches on customer credit, bookings assign controls and support-agent refunds; unchecked
mutation results (wallet ledger, SKU update, refund path); providers directory cap; scheduling UTC/London labels;
dashboard cache TTL; the ~20 swallowed-error empty states. See the audit doc.

---

# AS BUILT — 2026-09-18

All six PRs are applied in the working tree. Verification: `pnpm -r typecheck` green across all 11
packages, `vitest run` 237 passed / 2 skipped, and all 13 edited queries executed live against the
project and returned rows (the `as any` casts mean tsc cannot catch a bad column, so the live sweep
is the real check).

Two deliberate deviations from the plan, both authorization side effects the plan would have shipped
by accident:

1. **Refunds stay a finance permission.** Moving the ticket page to the service-role client makes
   `payments` visible to every ticket role, and the UI's invisible-payment state was the only thing
   stopping a `support_agent` from refunding — `/api/tickets/[id]/actions` gates refunds on
   `can_manage_tickets`. The refund branch now checks `permissionsFromRoles(roles).can_manage_payments`
   and returns 403 without it; `TicketClient` takes a `canManagePayments` prop so the button is hidden
   with an explanatory line rather than 403-ing on click. Effective capability is unchanged from before
   the fix.
2. **Search PII stays on `can_manage_users`.** `requireAdminRole()` with no argument would have given
   analyst roles name/email/phone search that currently returns nothing. The people query is skipped
   and its section hidden unless the admin has the same permission `/customers` requires. Bookings,
   tickets, payments, promos and SKUs are now correct for every admin role, which was the bug.

Also confirmed before writing PR 4: `user_role` enum is `{customer,provider,admin}` and both existing
admins are `role='admin'`, so setting the new profile to `admin` matches the invariant
`set_admin_user_roles` enforces.

PR 5 data check: **closed, no data fix needed.** The two live rows are `FIRST5GBP` (fixed, 500 = £5.00)
and `WELCOME10` (percent, 10). Both are seed rows already stored correctly in pence, so the pounds-as-pence
bug never reached the data — it only affected promos created through the admin form, and none were.
No UPDATE was run.

Uncommitted. The working tree also holds unrelated in-progress provider/UI work, so stage by explicit
path. Note the admin pages now import `@/components/icons/koboyo`, which is still untracked — it must
go in the same commit or the build breaks.
