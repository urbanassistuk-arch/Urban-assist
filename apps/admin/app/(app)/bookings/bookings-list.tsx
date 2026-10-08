import { bookingStatusLabel } from '@urban-assist/domain/job-status';
import { Briefcase, ChevronRight } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  listAdminBookings,
  withParams,
  type AdminBookingFilters,
  type BookingPaging,
  type BookingSortColumn,
} from '../../../lib/admin-bookings';
import {
  TableTile,
  BentoEmpty,
  StatusChip,
  statusToneFrom,
} from '@/components/bento';
import { Pager } from '@/components/pager';
import { AssignmentPanel } from './assignment-panel';

export async function BookingsList(props: {
  db: SupabaseClient;
  filters: AdminBookingFilters;
  paging: BookingPaging;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const { db, filters, paging, searchParams } = props;
  const { bookings, count, page, pageCount } = await listAdminBookings(
    db as any,
    filters,
    paging,
  );
  if (page !== paging.page) {
    redirect(`/bookings${withParams(searchParams, { page })}`);
  }
  const from = count === 0 ? 0 : (page - 1) * paging.pageSize + 1;
  const to = Math.min(page * paging.pageSize, count);
  const pagerHref = (o: { page?: number; limit?: number }) =>
    `/bookings${withParams(searchParams, o)}`;

  const SORT_COLS: { label: string; sort: BookingSortColumn }[] = [
    { label: 'Created', sort: 'created_at' },
    { label: 'Scheduled', sort: 'scheduled_at' },
    { label: 'Total', sort: 'total_pence' },
    { label: 'Status', sort: 'status' },
  ];
  const NATURAL_DIR: Record<BookingSortColumn, 'asc' | 'desc'> = {
    created_at: 'desc',
    total_pence: 'desc',
    scheduled_at: 'asc',
    status: 'asc',
  };
  const nextDirFor = (col: BookingSortColumn): 'asc' | 'desc' =>
    paging.sort !== col ? NATURAL_DIR[col] : paging.dir === 'asc' ? 'desc' : 'asc';
  const sortHref = (sort: BookingSortColumn, dir: 'asc' | 'desc') =>
    `/bookings${withParams(searchParams, { sort, dir, page: 1 })}`;

  if (count === 0) {
    return (
      <TableTile>
        <BentoEmpty icon={Briefcase} message="No bookings yet." />
      </TableTile>
    );
  }

  return (
    <>
      <TableTile
        header={
          <p className="text-sm text-muted">
            Showing {from}–{to} of {count} booking{count !== 1 ? 's' : ''}.
          </p>
        }
      >
        <div
          className="hidden border-b border-hairline bg-white px-5 py-2 sm:flex sm:items-center sm:gap-6"
        >
          {SORT_COLS.map((col) => {
            const active = paging.sort === col.sort;
            return (
              <div key={col.sort}>
                <Link
                  href={sortHref(col.sort, nextDirFor(col.sort))}
                  className={`inline-flex min-h-[44px] items-center gap-1 text-[11px] font-medium uppercase tracking-wider transition-colors hover:text-ink ${
                    active ? 'text-ink font-semibold' : 'text-muted'
                  }`}
                >
                  {col.label}
                  {active ? (
                    <>
                      <span className="sr-only">, sorted {paging.dir === 'asc' ? 'ascending' : 'descending'}</span>
                      <span aria-hidden="true">{paging.dir === 'asc' ? '▲' : '▼'}</span>
                    </>
                  ) : null}
                </Link>
              </div>
            );
          })}
        </div>
        <div className="divide-y divide-hairline sm:hidden">
          {bookings.map((b) => (
            <article key={b.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono-utility text-xs text-muted">{b.short_code ?? b.id.slice(0, 8)}</p>
                  <p className="mt-1 text-sm font-semibold text-ink">{b.category_name ?? 'Uncategorised'}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <StatusChip tone={statusToneFrom(b.status)}>{bookingStatusLabel(b.status)}</StatusChip>
                  {b.preferred_provider_id ? (
                    <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-accent-deep">
                      Pref · {b.preference_outcome}
                    </span>
                  ) : null}
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div><dt className="text-muted">Customer</dt><dd className="mt-0.5 truncate text-ink">{b.customer_name ?? b.customer_email ?? 'Unknown'}</dd></div>
                <div><dt className="text-muted">Provider</dt><dd className="mt-0.5 truncate text-ink">{b.provider_name ?? 'Unassigned'}</dd></div>
                {b.preferred_name ? (
                  <div className="col-span-2">
                    <dt className="text-muted">Preferred</dt>
                    <dd className="mt-0.5 truncate text-ink">{b.preferred_name}</dd>
                  </div>
                ) : null}
                <div><dt className="text-muted">Schedule</dt><dd className="mt-0.5 text-ink">{new Date(b.scheduled_at).toLocaleString()}</dd></div>
                <div><dt className="text-muted">Total</dt><dd className="mt-0.5 font-mono-utility text-ink">£{((b.total_pence ?? 0) / 100).toFixed(2)}</dd></div>
              </dl>
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline pt-3">
                {['pending_match', 'unmatched'].includes(b.status) && !b.provider_id && <AssignmentPanel bookingId={b.id} />}
                {b.provider_id && !['completed', 'in_progress'].includes(b.status) && (
                  <Link className="tap inline-flex items-center rounded-xl border border-hairline bg-white px-3 text-xs text-ink" href={'/bookings/' + b.id + '/assign'}>Reassign</Link>
                )}
                <Link aria-label="View booking" href={'/bookings/' + b.id} className="tap inline-flex items-center justify-center rounded-xl border border-hairline bg-white">
                  <ChevronRight className="h-4 w-4 text-muted" />
                </Link>
              </div>
            </article>
          ))}
        </div>
        <div className="hidden divide-y divide-hairline sm:block">
        {bookings.map((b) => (
          <div
            key={b.id}
            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 min-h-[44px] hover:bg-bg/60 transition-colors"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono text-muted">
                  {b.short_code ?? b.id.slice(0, 8)}
                </span>
                <StatusChip tone={statusToneFrom(b.status)}>
                  {bookingStatusLabel(b.status)}
                </StatusChip>
                {b.preferred_provider_id ? (
                  <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-accent-deep">
                    Pref · {b.preference_outcome}
                  </span>
                ) : null}
                <span className="text-xs font-mono text-ink">
                  £{((b.total_pence ?? 0) / 100).toFixed(2)}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {b.category_name ?? 'Uncategorised'} · {b.postcode ?? 'No postcode'} ·{' '}
                {new Date(b.scheduled_at).toLocaleString()}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted">
                {b.customer_name ?? b.customer_email ?? 'Unknown customer'} ·{' '}
                {b.provider_name ?? 'Unassigned'}
                {b.preferred_name ? ` · prefers ${b.preferred_name}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {['pending_match', 'unmatched'].includes(b.status) && !b.provider_id && (
                <AssignmentPanel bookingId={b.id} />
              )}
              {b.provider_id && !['completed', 'in_progress'].includes(b.status) && (
                <Link
                  className="rounded-xl border border-hairline bg-white px-3 py-1.5 text-xs text-ink hover:bg-bg transition-colors"
                  href={'/bookings/' + b.id + '/assign'}
                >
                  Reassign
                </Link>
              )}
              <Link aria-label="View booking" href={'/bookings/' + b.id} className="tap">
                <ChevronRight className="h-4 w-4 text-muted" />
              </Link>
            </div>
          </div>
        ))}
        </div>
      </TableTile>
      <Pager
        page={page}
        pageCount={pageCount}
        pageSize={paging.pageSize}
        count={count}
        href={pagerHref}
      />
    </>
  );
}
