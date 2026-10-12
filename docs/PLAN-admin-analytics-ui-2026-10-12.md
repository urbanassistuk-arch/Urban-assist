# PLAN — Admin analytics UI (PR13 of the admin 16-module plan)

Executor: Codex. Scope: UI only. The data layer shipped in PR12 (`feat/admin-pr12-metrics`). No new dependencies — no chart library; inline SVG/CSS bars like the existing `TrendBars` / `SparkBars`.

## Goal

A founder opens `/analytics`, picks a date range, and sees GMV, commission, bookings, signups and refunds per day from stored history (not a live scan), with period totals. The dashboard shows it is live.

## Reuse (do not reinvent)

| Need | Use |
|---|---|
| History | `rpc('get_daily_metrics', { p_from, p_to })` (service role via `requireAdminPermission('can_view_audit_log')` → every role may view). Row: `day, bookings_created, bookings_completed, bookings_cancelled, gmv_pence, commission_pence, refunds_pence, signups_customer, signups_provider, active_customers, active_providers, tickets_opened, computed_at`. Days with no row simply did not exist yet — render as 0 and say so in a footnote ("history starts <first day>"). |
| Backfill | Ops runs `GET /api/cron/backfill-metrics?from=…&to=…` with the CRON secret once; the UI does not need a button. |
| Dashboard | `components/live-refresh.tsx` is already mounted on `/` (30 s `router.refresh`, "Live · refreshed hh:mm"). Tiles "Signups today" / "Commission today" already exist. |
| Existing analytics page | `app/(app)/analytics/page.tsx`: keep the all-time KPIs (`get_admin_analytics`) and the 30-day city/category breakdowns; replace the 14-day live trend block with the stored series. `admin-analytics-trends.ts` has the bar helpers (`buildDailyBookingTrend` shape) to mirror. |
| Layout | `bento.tsx` (`StatTile`, `BentoTile`, `SectionHeader`), `@urban-assist/ui` `Input type="date"`, `Button`. |

## Build

### `/analytics`
1. GET form at the top: `from` / `to` (`<input type="date">`), preset links **7d / 30d / 90d / This month / Last month** (`?from=&to=` in Europe/London — use `todayLondonIso()` from `lib/admin-bookings.ts`). Default: last 30 days. Clamp any range to 400 days.
2. Period totals (`StatTile` × 6): GMV, Commission, Bookings created / completed, Cancellations, Signups (customers + providers), Refunds. Each with a one-line "vs previous period" delta (fetch the same-length range immediately before; `percentageChange` in `lib/dashboard-metrics.ts`).
3. Series tiles (inline SVG bars, one per metric; a `<title>` per bar for hover): GMV + commission (stacked or two tones), bookings created vs completed, signups, refunds. Weekday labels under the bars for ranges ≤ 31 days, week labels above that.
4. Table (collapsible `<details>`): one row per day with every column, newest first, "Export CSV" link that reuses the current range → `GET /api/metrics/export?from&to` — **add this small route** copying `app/api/payments/export/route.ts` (roles: all admin roles; audit `EXPORT_METRICS_CSV`; writer from `lib/csv-export.ts`).
5. Keep the preference metrics block and the 30-day breakdowns below; they are live queries and still useful.

### Dashboard
- Nothing beyond what PR12 mounted, except: if `signupsToday`/`commissionTodayPence` are `—`, show a muted hint "Run Sync to compute today" next to the Sync button (the `SyncButton` has `err` state; add a hint prop or a sibling span).

## Guard rails
- The series must come from `get_daily_metrics`; do not re-scan `bookings` for ranges (the 14-day live block capped at 10k rows — that is what this replaces).
- Pence everywhere; format once with `gbp()`.
- No new npm deps.

## Tests
- `apps/admin/lib/admin-metrics-range.test.ts` for the range parsing/clamping and preset helpers you add (pure functions).
- Playwright smoke in `e2e/tests/admin.e2e.spec.ts`: `/analytics?from=2026-09-01&to=2026-09-30` renders the six stat tiles and the table (seeded stack may have zero history — assert structure, not numbers).

## Acceptance
1. `/analytics?from=2026-09-01&to=2026-09-30` shows September totals from `daily_metrics` and the per-day table; changing the range re-renders without a live bookings scan.
2. `/api/metrics/export?from=…&to=…` downloads the same rows and leaves an `EXPORT_METRICS_CSV` audit row.
3. Dashboard header shows "Live · refreshed hh:mm" ticking.
4. `pnpm --filter admin typecheck`, `lint`; `vitest run apps/admin` green.
