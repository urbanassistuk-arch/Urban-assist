# PLAN — Admin support + moderation UI (PR10 of the admin 16-module plan)

Executor: Codex. Scope: UI only. The data layer shipped in PR9 (`feat/admin-pr9-tickets-moderation`). Do not add SQL, RPCs, or new dependencies.

## Goal

Ops can work a ticket end to end (filter → open → reply → resolve) without Supabase Studio, see what is overdue, hide a review with a reason, and clear the user-report queue. Customers see support replies on their Help page and can report a review or message.

## Reuse (do not reinvent)

| Need | Use |
|---|---|
| Ticket list | `listAdminTickets(db, actorId, filters, paging)`, `readTicketFilters(searchParams)`, `readTicketPaging(searchParams)` in `apps/admin/lib/admin-tickets.ts`. Rows carry `priority`, `due_at`, `overdue`, `assignee_name`, `customer_name`. Filters: `status`, `priority`, `assignee` (`me` / `unassigned` / uuid), `category`, `q`, `overdue=1`. Same `{ page, pageCount, count }` as bookings → `Pager` (`components/pager.tsx`). |
| Ticket detail timeline | Already merges `support_ticket_messages` (notes + replies, `metadata.kind`) with audit rows. Replies render with `description: 'Reply sent to customer'`. |
| Ticket actions (client `fetch`, as `ticket-client.tsx` does today) | `PATCH /api/tickets/[id]` `{ status? , assigned_to?, priority?, due_at? }` — 409 with `cannot_move_<from>_to_<to>` on an illegal move; `TICKET_TRANSITIONS` / `canTicketTransition` in `lib/admin-tickets.ts` tell the UI which buttons to offer. `POST /api/tickets/[id]/actions` gains `{ action: 'reply', content }` next to `note`. |
| Review moderation | `POST /api/ratings/actions` `{ action: 'hide' \| 'unhide', reviewId, note }` (`note` = reason, min 3 chars for hide). Existing `quality-actions.tsx` is the place. Hidden reviews have `hidden_at/hidden_by/hidden_reason`; select them on `/ratings` (service role already). |
| Reports queue | `listUserReports(db, status)` (`open` default, `all` / `resolved` / `dismissed`) and `POST /api/moderation/reports/[id]` `{ outcome: 'resolved' \| 'dismissed', resolution }` from `lib/admin-moderation.ts`. |
| Layout | `apps/admin/components/bento.tsx` (`TableTile`, `StatusChip` tones success/pending/danger/accent, `BentoEmpty`), `@urban-assist/ui` controls. Macros for replies: `TICKET_NOTE_MACROS` in `lib/admin-ticket-macros.ts`. |

## Build

### `/tickets` (`tickets/page.tsx`)
1. Replace the "latest 50" query with `listAdminTickets` + `Pager`. Filter chips (GET form): status (all/open/in_review/resolved/closed), priority, assignee (All / Mine / Unassigned), "Overdue only", search box.
2. Row: created, customer, category, description (2-line clamp), priority chip (`urgent` danger, `high` accent, else pending), status chip, assignee, **SLA** cell: due date; red "overdue" chip when `overdue`; "first reply in Xh" when `first_response_at` (else "no reply yet").
3. Header stat tiles from the current filter: total, open, overdue (derive from the fetched page is fine; a second `listAdminTickets` with `overdue: true` and `pageSize: 25` gives the count cheaply).

### `/tickets/[id]` (`ticket-client.tsx`)
1. Two composers: **Internal note** (existing) and **Reply to customer** (new, with the macro picker). Reply posts `action: 'reply'`; show a confirmation that the customer was notified.
2. Status control: only the targets `canTicketTransition(ticket.status, t)` allows; "Reopen" when resolved/closed. Priority select + due date (`datetime-local`) → `PATCH` with `priority` / `due_at`.
3. Timeline: style `metadata.kind === 'reply'` differently from notes (e.g. accent border, "to customer" label).

### `/ratings` (`ratings/page.tsx` + `quality-actions.tsx`)
1. Add **Hide** (reason prompt, min 3 chars) / **Unhide** to the actions; show a "Hidden" chip + reason on hidden rows. Add a `hidden=1` filter.

### `/moderation` (new, `can_manage_users`)
1. Reports queue table: created, reporter, target type + id (link to `/ratings?review=<id>` for reviews, to the profile page for profiles), reason, status.
2. Per row: **Hide review** (reviews only, calls `/api/ratings/actions` hide, then resolves the report), **Open ticket** (POST the existing `open_ticket` quality action when the target is a review), **Dismiss** / **Resolve** with a resolution note → `/api/moderation/reports/[id]`.
3. Nav: Support → Moderation (`components/nav-sections.ts`, icon `Flag`).

### Customer app
1. `/help` (`help-client.tsx`): under each own ticket, list its replies from `support_ticket_messages` (RLS already limits to `kind='reply'` on own tickets): `select('id, body, created_at').eq('ticket_id', …).order('created_at')`.
2. `/reviews` (`(dashboard)/reviews/page.tsx`): add `hidden_at` to the select and show a "Hidden by moderation" chip when set (the author-read policy returns it).
3. "Report" link on provider-page review cards and in the message thread → `POST /api/report` `{ target_type, target_id, reason }`; 409 = "You already reported this".

## Guard rails
- Never `select('*')`; name columns. `support_ticket_messages` is service-role in admin; the customer reads it through RLS only.
- Hide requires a reason; the route 400s without one.
- Don't add a delete anywhere: reviews are hidden, reports are resolved/dismissed, tickets are closed.

## Tests
- `apps/admin/lib/admin-ticket-view.test.ts` for any SLA/label helpers you add.
- Playwright `e2e/tests/admin.e2e.spec.ts`: "reply to a ticket → a `notifications` row of type `ticket.reply` exists for the customer and the ticket's `first_response_at` is set" (fixture ticket via `serviceClient()` from `e2e/support/fixtures.ts`; mutating runs stay behind `E2E_ALLOW_MUTATING=1`).

## Acceptance
1. Filter `/tickets?status=open&overdue=1` → only overdue open tickets; pager works.
2. Reply from a ticket: customer `/help` shows the reply; `/audit` has `TICKET_REPLY`.
3. Hide a 1★ review with a reason: gone from the provider page and the home strip, `rating_avg` rises, `/ratings?hidden=1` lists it with the reason, `/audit` has `REVIEW_HIDE`.
4. Resolve a report from `/moderation`: it leaves the open queue; `/audit` has `REPORT_RESOLVE`.
5. `pnpm --filter admin typecheck`, `lint`; `vitest run apps/admin` green.
