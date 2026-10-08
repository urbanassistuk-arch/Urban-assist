# Admin Bookings: URL-driven pagination, sorting, streaming

Brief for the implementing agent. Scope is the admin app only: `apps/admin`.
Read this whole file before editing anything. Do not widen scope.

## Context

`apps/admin/app/(app)/bookings/page.tsx` calls `listAdminBookings` in
`apps/admin/lib/admin-bookings.ts`, which fetches up to 100 rows with
`count: 'exact'` and renders them all. Problems, in priority order:

1. **Silent truncation.** The header reads "N bookings match the current view"
   using the exact count, but only 100 rows render. Nothing tells ops that
   rows past 100 exist. There is no way to reach them.
2. **Unbounded dropdowns.** `page.tsx` lines 34–35 load every provider and
   every customer profile with no limit and render each as an `<option>`.
   This payload grows faster than the bookings list.
3. **No index for the default sort.** Existing indexes on `bookings`:
   `(customer_id, created_at desc)`, `(provider_id, scheduled_at)`,
   `(status)`. Nothing covers `ORDER BY created_at DESC`, so Postgres sorts
   the whole filtered set every request.
4. **No streaming.** The page is `force-dynamic` with no Suspense boundary,
   so the header, preset chips and filter form all wait on the slowest query.
5. **Timezone bug.** `todayLondonIso()` returns a London calendar date, but
   `listAdminBookings` turns `from`/`to` into `T00:00:00.000Z` /
   `T23:59:59.999Z`. During BST the "Today" preset misses bookings between
   00:00 and 01:00 London time and includes the following day's 00:00–01:00.

Facts that constrain the design:

- Desktop (`sm:` and up) is already a compact row list, not cards. Only the
  mobile breakpoint renders cards. Keep both; do not redesign the visuals.
- `bookings.address_id` is `NOT NULL` (`supabase/migrations/0001_schema.sql:148`),
  so the `addresses!inner` join never drops rows. Leave it alone.
- `AssignmentPanel` (`bookings/assignment-panel.tsx`) is a client component
  that only fetches `/api/bookings/[id]/assignment-options` when opened. It
  costs nothing on initial render. Keep it inline in the row.
- `apps/admin/app/api/bookings/export/route.ts` calls
  `listAdminBookings(db, filters, 10_000)`. Its test
  (`route.test.ts:137`) asserts that exact third argument. Export must stay
  unpaginated.
- `getBookingFilterOptions` in `admin-bookings.ts` already limits providers
  and customers to 500 but the page does not use it.
- Existing unit tests: `apps/admin/lib/admin-bookings.test.ts` (vitest, pure
  function tests, no Supabase mock). Extend this file.
- `@urban-assist/ui` has no pagination component. Build one in the admin app
  under `apps/admin/components/`; do not add it to the shared package.
- Owner rule: never add Claude-Session or session links to commits or PRs.
- Owner rule: commit with `git commit --only <paths>`. The working tree has
  many unrelated untracked and staged files. Check the stat file count before
  pushing.
- Migrations: the live DB is applied via the Supabase MCP, which renames the
  version. Author the migration file under `supabase/migrations/` with a
  `YYYYMMDDHHMMSS_` prefix; do not apply it yourself. Note in the PR that it
  needs applying.

## Deliverable: one PR, five commits in this order

### Commit 1: paging in the query service

File: `apps/admin/lib/admin-bookings.ts`

Add:

```ts
export const BOOKING_PAGE_SIZES = [25, 50, 100] as const;
export type BookingPageSize = (typeof BOOKING_PAGE_SIZES)[number];
export const DEFAULT_BOOKING_PAGE_SIZE: BookingPageSize = 50;

export const BOOKING_SORT_COLUMNS = [
  'created_at',
  'scheduled_at',
  'total_pence',
  'status',
] as const;
export type BookingSortColumn = (typeof BOOKING_SORT_COLUMNS)[number];

export interface BookingPaging {
  page: number;            // 1-based, >= 1
  pageSize: BookingPageSize;
  sort: BookingSortColumn;
  dir: 'asc' | 'desc';
}

export function defaultBookingSort(
  preset: BookingFilterPreset | null,
): Pick<BookingPaging, 'sort' | 'dir'>;

export function readBookingPaging(
  input: Record<string, string | string[] | undefined>,
  preset: BookingFilterPreset | null,
): BookingPaging;
```

Rules for `readBookingPaging`:

- `page`: parse int, default 1, clamp to `>= 1`. Non-numeric → 1.
- `limit`: must be one of `BOOKING_PAGE_SIZES`, otherwise default 50.
- `sort`: must be in `BOOKING_SORT_COLUMNS`, otherwise the preset default.
  Never pass an unvalidated string to `.order()`.
- `dir`: `'asc' | 'desc'`, otherwise the preset default.

`defaultBookingSort`:

| preset | sort | dir |
|---|---|---|
| `needs_match` | `scheduled_at` | `asc` |
| `preference_pending` | `scheduled_at` | `asc` |
| `today` | `scheduled_at` | `asc` |
| `disputed` | `created_at` | `desc` |
| `null` | `created_at` | `desc` |

Change `listAdminBookings` signature to:

```ts
export async function listAdminBookings(
  db: SupabaseClient,
  filters: AdminBookingFilters,
  pagingOrLimit: BookingPaging | number = DEFAULT_BOOKING_PAGE_SIZE,
): Promise<{ bookings: AdminBookingRow[]; count: number; page: number; pageCount: number }>
```

- When the third argument is a **number** (the export route's existing call),
  keep today's behaviour exactly: `.order('created_at', desc).order('id', desc).limit(n)`,
  clamped to `[1, 10_000]`, and return `page: 1, pageCount: 1`. The export
  test must keep passing unchanged.
- When it is a **`BookingPaging`**:
  - `from = (page - 1) * pageSize`, `to = from + pageSize - 1`.
  - `.order(sort, { ascending: dir === 'asc' }).order('id', { ascending: false }).range(from, to)`.
    The `id` tiebreaker is required; without it rows can repeat or vanish
    between pages when `created_at` or `scheduled_at` collide.
  - `pageCount = Math.max(1, Math.ceil(count / pageSize))`.
  - If `page > pageCount`, do **not** throw and do not return an empty page.
    Re-run the query once with `page = pageCount` and return that page with
    the corrected `page` value. The caller will redirect to it.

Fix the timezone bug in the same commit, because paging and the Today
preset interact and the fix touches the same lines:

- Add a pure helper `londonDayBoundsUtc(dateIso: string): { start: string; end: string }`
  that converts a `YYYY-MM-DD` London calendar date to UTC ISO instants for
  that day's `00:00:00.000` London start and the next day's `00:00:00.000`
  London start. Use `Intl.DateTimeFormat` with `timeZone: 'Europe/London'`
  to get the offset; no new dependency.
- `from` filter becomes `.gte('scheduled_at', start)`; `to` becomes
  `.lt('scheduled_at', nextDayStart)`. Half-open interval, no `23:59:59.999`.

Export a row type `AdminBookingRow` for the mapped shape (the object built
in the `.map()`), so the page can type its props. Keep the `as any[]` cast
on the raw PostgREST result; do not try to type the embedded select.

Tests in `apps/admin/lib/admin-bookings.test.ts`:

- `readBookingPaging`: defaults; clamps `page=0` and `page=-3` to 1;
  `page=abc` to 1; rejects `limit=33`; rejects `sort=password`; rejects
  `dir=sideways`; preset defaults from the table above; explicit `sort`
  overrides the preset default.
- `londonDayBoundsUtc`: `'2026-07-15'` (BST) → start `2026-07-14T23:00:00.000Z`,
  end `2026-07-15T23:00:00.000Z`; `'2026-01-15'` (GMT) → start
  `2026-01-15T00:00:00.000Z`, end `2026-01-16T00:00:00.000Z`; the BST→GMT
  switch day `'2026-10-25'` has a 25-hour span.

### Commit 2: indexes

New file `supabase/migrations/<timestamp>_bookings_list_indexes.sql`:

```sql
-- Default admin list sort. Tiebreaker on id matches the query's second ORDER BY.
create index if not exists bookings_created_at_id_idx
  on public.bookings (created_at desc, id desc);

-- Admin "Needs match" / "Preference pending" queue: unassigned, open status.
create index if not exists bookings_unassigned_queue_idx
  on public.bookings (scheduled_at asc, id desc)
  where provider_id is null and status in ('pending_match', 'unmatched');
```

Also mirror anything `supabase/seed.sql` needs if it re-creates indexes
(check first; it probably does not). Do not apply the migration.

### Commit 3: page wiring, paginator, dropdown limit

Files: `apps/admin/app/(app)/bookings/page.tsx`,
new `apps/admin/components/pager.tsx`.

`page.tsx`:

- Read `paging = readBookingPaging(searchParams, filters.preset)`.
- Call `listAdminBookings(db, filters, paging)`.
- If the returned `page !== paging.page`, `redirect()` (from `next/navigation`)
  to the same URL with `page` replaced. Build that URL with a helper
  `withParams(searchParams, overrides)` that copies every existing param and
  applies overrides, deleting a key when the override is `undefined`. Put the
  helper in `apps/admin/lib/admin-bookings.ts` as a pure function and test it.
- Replace the two unbounded profile queries with
  `getBookingFilterOptions(db)`. Keep the category query inside it too (it
  already is). Delete the inline `db.from('profiles')` calls.
- Header subtitle becomes `Showing {from}–{to} of {count} booking(s).` where
  `from = (page-1)*pageSize+1` and `to = min(page*pageSize, count)`. When
  `count === 0`, keep the existing "No bookings yet." empty state.
- Render `<Pager />` directly under the list tile, both breakpoints.
- Filter form: do **not** add a hidden `page` input. Submitting filters must
  reset to page 1. Do carry `limit`, `sort`, `dir` as hidden inputs when
  present, so changing a filter keeps the page size and sort.
- Preset chip links already go to `/bookings?preset=x` with no page. Keep.
- The "Unassigned queue" / "With preference" header links and "Reset" also
  already drop `page`. Keep.
- Export link: build from `searchParams` **minus** `page`, `limit`, `sort`,
  `dir`. The export route ignores them anyway, but do not leak them.

`components/pager.tsx` (server component, no `'use client'`):

```ts
export function Pager(props: {
  page: number;
  pageCount: number;
  pageSize: number;
  count: number;
  href: (overrides: { page?: number; limit?: number }) => string;
})
```

- Renders: Previous link, "Page X of Y", Next link, and a page-size selector
  as three links (25 / 50 / 100) with the active one styled like the active
  preset chip (`border-ink bg-ink text-bg`).
- Previous on page 1 and Next on the last page render as disabled spans with
  `aria-disabled="true"`, not links.
- Changing page size resets to page 1.
- `<nav aria-label="Pagination">` wrapper. Minimum tap target 40px, matching
  the preset chips.
- Styles reuse the existing link classes from the page
  (`rounded-xl border border-hairline bg-white px-4 py-2 text-sm text-ink hover:bg-bg`).

### Commit 4: Suspense boundary

Files: `apps/admin/app/(app)/bookings/page.tsx`,
new `apps/admin/app/(app)/bookings/bookings-list.tsx`.

- Move the `listAdminBookings` call and everything that depends on it
  (the empty state, the two breakpoint lists, the `<Pager>`, the redirect
  logic) into an async server component `BookingsList` in `bookings-list.tsx`.
  Props: `filters`, `paging`, `searchParams`. It calls `requireAdminRole()`
  itself to get `db`; that function is already memoised per request via
  `getSupabaseServer`, so the second call is free.
- `page.tsx` renders header, preset chips and filter form synchronously
  (they only need `getBookingFilterOptions`), then:

  ```tsx
  <Suspense key={listKey} fallback={<TableSkeleton rows={paging.pageSize > 50 ? 12 : 8} cols={6} />}>
    <BookingsList filters={filters} paging={paging} searchParams={searchParams} />
  </Suspense>
  ```

  where `listKey` is the serialised relevant search params (all filter keys
  plus `page`, `limit`, `sort`, `dir`). Without the `key`, navigating between
  pages keeps showing stale rows until the new ones arrive.
- `TableSkeleton` is exported from `@urban-assist/ui` and is already used in
  `bookings/loading.tsx`.
- The header subtitle depends on `count`, which is now inside the boundary.
  Move the subtitle text into `BookingsList` (render it as the first line
  inside the tile) and set the `PageHeader` subtitle to the static
  "Filter, sort and assign bookings." — or leave `subtitle` undefined if the
  component allows it. Check `@/components/bento`.
- `redirect()` inside a Suspense boundary works in Next 16 (it throws, Next
  catches it). Confirm with a manual test: visit `/bookings?page=999`.

### Commit 5: sortable headers (desktop only)

File: `apps/admin/app/(app)/bookings/bookings-list.tsx`.

- Above the desktop `sm:block` row list, add one header row (not a `<table>`;
  the rows are flex `div`s and converting to a semantic table is out of scope
  here). Four sort links: Created, Scheduled, Total, Status. Each is a
  `<Link>` to `href({ sort, dir, page: 1 })`. Clicking the active column
  flips `dir`; clicking a different column sets it with that column's natural
  default (`desc` for `created_at` and `total_pence`, `asc` for the others).
- Active column shows an arrow (`▲` / `▼`) and `aria-sort="ascending|descending"`.
  Do not add an icon library import for this; the two characters are fine.
- Mobile: no sort UI. The URL still applies.

## Out of scope: do not do these

- A details drawer / slide-over. `/bookings/[bookingId]` exists; if ops ask
  later it will be an intercepting route, not client-side fetching.
- Counts on preset chips.
- Converting the row list to `<table>`.
- Changing `AssignmentPanel`.
- Cursor / keyset pagination.
- Changing the export route or its 10,000 cap.
- Any change under `apps/customer` or `apps/provider`.
- Applying the migration to the live project.

## Verification before opening the PR

1. `pnpm --filter admin typecheck` and `pnpm --filter admin lint` clean.
2. `pnpm --filter admin test` green, including the untouched
   `app/api/bookings/export/route.test.ts`.
3. Manual, against a local dev server on the admin app:
   - `/bookings` shows "Showing 1–50 of N", pager renders, Next works.
   - `/bookings?page=999` redirects to the last page.
   - `/bookings?page=0`, `?limit=7`, `?sort=drop_table`, `?dir=x` all render
     page 1 with defaults; nothing throws.
   - `/bookings?preset=needs_match` sorts by scheduled_at ascending with no
     `sort` in the URL; the Scheduled header shows ▲.
   - Apply a filter while on page 3 → lands on page 1 with the filter applied
     and the previous `limit` kept.
   - Click Export CSV while on page 2 with `sort=total_pence` → the request
     URL contains neither `page` nor `sort`.
   - Walk pages 1→2→3 and back on the unfiltered list; no booking short code
     appears twice and none is skipped (check against the exact count).
   - Dropdowns: view source, confirm at most 500 `<option>` per profile
     select.
4. Record what you ran and saw under `docs/test-evidence/` only if that
   directory is already tracked in git; otherwise put the notes in the PR
   description.

## PR description must include

- Which of the five commits touch behaviour vs. which are pure additions.
- The migration file path and the sentence "Not applied; needs the Supabase
  MCP or dashboard SQL editor."
- The BST test vectors from Commit 1 so a reviewer can eyeball them.
- The manual verification checklist above with pass/fail per line.
