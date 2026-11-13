# Chef on Demand — customer-side fixes (2026-11-13)

Three owner-reported issues. All root causes confirmed in code + live DB (`xouanfmyieodnqmmkuxi`).
Ship order: **A → B → C** (A and B need no migration; C does).

---

## A. Chef bookings missing from "My bookings"  (issue 3)

**Root cause.** `apps/customer/app/(dashboard)/bookings/page.tsx` queries only the `bookings`
table. Chef requests live in `chef_bookings` (separate table, own 5-state machine), and
`chef_bookings.booking_id` is never populated (live: 2 rows, 0 linked). The only way to reach a
chef booking today is the redirect right after submitting (`book-form.tsx:180`).

**Fix (single file + small helper).**
1. In `bookings/page.tsx`, run a second query in `Promise.all` with the existing one:
   ```ts
   db.from('chef_bookings')
     .select('id, status, event_date, time_slot, guest_count, quoted_price_pence, assigned_chef, created_at')
     .eq('customer_id', user.id)
     .in('status', CHEF_TABS[tab])
   ```
   Explicit columns only. `select('*')` fails with 42501 because of the column grants
   (`chef_payout_pence` and `admin_notes` are revoked).
2. Tab mapping (`CHEF_TABS`):
   | tab | chef statuses |
   |---|---|
   | active | `requested`, `quoted`, `confirmed` |
   | completed | `completed` |
   | cancelled (Closed) | `cancelled` |

   Chef rows must **not** go through `bookingBelongsToTab` / `isPastUnmatched`, which only apply to service bookings.
3. Normalise both lists into one row shape `{ kind, id, href, title, meta, code, status, sortAt, priceLabel }`,
   merge them, and sort by `sortAt` descending. Chef rows sort on `event_date`; service bookings sort on `scheduled_at`.
4. Chef row rendering:
   - title "Chef on Demand", meta `ukDate(event_date) · slot label · N guests · assigned_chef ?? 'Chef to be assigned'`
   - code `#${id.slice(0,8).toUpperCase()}` (matches the chef detail page header; no short_code exists)
   - price `pence(quoted_price_pence)` or "Quote pending"
   - link `/bookings/chef/{id}`
5. Status pill: `StatusPill` reads the shared `job-status` vocabulary, which has no `requested/quoted/confirmed`.
   Add a small customer-local map `CHEF_STATUS_LABEL` (Request received / Quote ready / Confirmed /
   Completed / Cancelled) with tones, and render `<Badge>` directly for chef rows. Leave the domain vocabulary
   untouched.
6. Empty state: only show it when *both* lists are empty.

**Tests.** Unit-test the pure merge/tab helper (put it in `lib/customer-display.ts` next to `bookingBelongsToTab`, with a test
beside it): tab filtering per kind, sort order across kinds, null quote → "Quote pending".

---

## B. No feedback after the customer asks for a revised quote  (issue 1)

**Root cause.** `chef-booking-client.tsx` → "Discuss Again" → "Send & request another call" calls
`respond('discuss')`. On success the route returns `{status:'quoted'}` (unchanged), and the client
just closes the textarea (`setDiscussOpen(false)`). Nothing visible changes, so the customer
can't tell whether it worked.

**Fix (client only).**
1. After a successful `discuss`, call `toast("Your request for a revised quotation has been submitted — our booking manager will call you back shortly.", 'success')`.
   `<Toaster/>` is already mounted globally in `apps/customer/app/providers.tsx:100`.
2. Also show an inline confirmation inside the quote card, below the buttons, so it survives the toast timeout:
   "✓ Revision requested — we'll call you to rework your quote." Hold it in a `revisionRequested` state flag.
3. Clear that flag when realtime delivers a new `quoted_price_pence` or `quote_summary`, which means the admin re-quoted.
   At that point show a short "Your revised quote is ready" toast. The existing realtime subscription already receives
   the update; compare the incoming price/summary against the previous ones in the `setBooking` callback.
4. Disable "Send" when the textarea is empty. Optional: the route already defaults to "please call again".

**Known limit (stated, not built).** The inline state is per page load, so it doesn't persist across a reload.
Persisting it would need a `revision_requested_at` column (cleared by admin `send_quote`), which is worth adding
only if the owner wants it, or wants the admin list to flag "revision requested".

**Out of scope, mention to owner.** `discuss` only appends to `notes`. No email or push reaches the admin, so the
"we'll call you back" promise depends on someone watching the chef-requests queue.

---

## C. No chef rating option  (issue 2)

**Root cause.** The chef detail page's `completed` step says "Rate your chef", but no rating UI exists.
The existing `reviews` table can't be reused:
- `reviews.booking_id` FK → `bookings` (chef rows aren't there)
- `target_id` must be a profile (`assigned_chef` is free text)
- trigger `validate_review_participants` requires `bookings.status='completed'`

**Schema (new migration `…_chef_reviews.sql`, additive → safe to go live before code).**
```sql
create table public.chef_reviews (
  id uuid primary key default gen_random_uuid(),
  chef_booking_id uuid not null unique references public.chef_bookings(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 2000),
  created_at timestamptz not null default now()
);
alter table public.chef_reviews enable row level security;
revoke all on public.chef_reviews from anon, authenticated;
grant select on public.chef_reviews to authenticated;
grant all on public.chef_reviews to service_role;
create policy "chef_reviews author read" on public.chef_reviews
  for select using (author_id = auth.uid());
create policy "chef_reviews admin read" on public.chef_reviews
  for select using (public.user_role() = 'admin' and public.admin_has_permission('manage_bookings'));
```
- `unique(chef_booking_id)` → one review per booking; a duplicate insert → 23505 → 409.
- Don't put rating columns on `chef_bookings`: the customer update grant is `(status, notes)` and
  the RLS update policy only allows `requested/quoted`.
- **Mirror the revokes in `supabase/seed.sql`**, because the seed re-grants DML after migrations.
- Verify ACLs after apply (`relacl` on the table); the default ACL grants anon.

**API: `apps/customer/app/api/chef-bookings/[id]/review/route.ts` (POST).** Follows `/api/reviews`:
1. `getUser()` → 401; `writeRateLimit('reviews')` → 429; zod `{rating 1-5 int, comment ≤2000 optional}`.
2. Read the row with the **user** client (`select('id, status')` — RLS proves ownership) → 404 if missing;
   `status !== 'completed'` → 409 `not_completed`.
3. Insert with `createServiceRole()` (`author_id = user.id`); 23505 → 409 `already_reviewed`.

**UI.**
- `bookings/chef/[id]/page.tsx`: also fetch the caller's `chef_reviews` row (`rating, comment`) and pass it down.
- `chef-booking-client.tsx`: when `status === 'completed'`:
  - not yet rated → card with 5 tappable stars (`radiogroup` with `aria-label`s), optional comment, Submit;
    on success, success toast + switch to the thanks state
  - rated → "Thanks — you rated your chef N★" (+ comment)
- My Bookings completed tab (from A): show a "Rate" button on unrated chef rows linking to `/bookings/chef/{id}#rate`.
  Fetch reviewed ids with one `chef_reviews` `in()` query, the same way the page handles `reviews`.
- Admin `chef-requests/[id]/page.tsx`: show the rating/comment in the facts list (service-role read).

**Tests.** `review/route.test.ts` next to `respond/route.test.ts`: 401, 400 bad rating, 404 other
customer's booking, 409 not completed, 409 duplicate, 200 happy path.

---

## Delivery constraints

- **Prod shares this Supabase project.** The migration is live the moment it's applied, before any deploy. Table-only and
  additive, so that's safe. Apply C's migration first, then ship code.
- MCP `apply_migration` renames the version. Record repo filename → remote version in the PR.
- Current branch `fix/implicit-state-machine-guards` is already merged (#225). Branch fresh from `main`
  (`fix/chef-customer-feedback-rating-list`). Use `git commit --only <paths>` because the index holds unrelated files.
- Gates: `pnpm typecheck`, customer vitest, then a live E2E: book chef → admin quote → Discuss Again (toast) →
  admin requote ("revised quote ready") → accept → admin complete → appears in Completed tab → rate → Rate button disappears.
- No `select('*')` anywhere on `chef_bookings` / `chef_reviews`.

## Not doing (raise only if asked)
- Home and account booking widgets showing chef bookings.
- Persisted "revision requested" state / admin notification on discuss.
- Chef profile aggregates (`rating_avg`): there's no chef identity until `chef_bookings.provider_id` exists.
