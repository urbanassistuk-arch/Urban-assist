import { Suspense } from 'react';
import { bookingStatusLabel } from '@urban-assist/domain/job-status';
import { requireAdminRole } from '../../../lib/admin-auth';
import { BookingsList } from './bookings-list';

import Link from 'next/link';
import { Button, Input, Select, TableSkeleton } from '@urban-assist/ui';
import {
  BOOKING_FILTER_PRESETS,
  bookingPresetHref,
  DEFAULT_BOOKING_PAGE_SIZE,
  defaultBookingSort,
  getBookingFilterOptions,
  readBookingFilters,
  readBookingPaging,
  withParams,
} from '../../../lib/admin-bookings';
import {
  PageHeader,
  BentoTile,
} from '@/components/bento';

export const dynamic = 'force-dynamic';

export default async function BookingsPage(
  props: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
  }
) {
  const searchParams = await props.searchParams;
  const { db } = await requireAdminRole();
  const filters = readBookingFilters(searchParams);
  const paging = readBookingPaging(searchParams, filters.preset);
  const filterOptions = await getBookingFilterOptions(db as any);
  const exportHref =
    '/api/bookings/export' +
    withParams(searchParams, {
      page: undefined,
      limit: undefined,
      sort: undefined,
      dir: undefined,
    });
  const presetDefault = defaultBookingSort(filters.preset);
  const listKey = JSON.stringify({
    ...filters,
    page: paging.page,
    limit: paging.pageSize,
    sort: paging.sort,
    dir: paging.dir,
  });

  return (
    <div>
      <PageHeader
        title="Bookings"
        subtitle="Filter, sort and assign bookings."
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              className="rounded-xl border border-hairline bg-white px-4 py-2 text-sm text-ink transition-colors hover:bg-bg"
              href={filters.unassigned ? '/bookings' : '/bookings?unassigned=1'}
            >
              {filters.unassigned ? 'All bookings' : 'Unassigned queue'}
            </Link>
            <Link
              className="rounded-xl border border-hairline bg-white px-4 py-2 text-sm text-ink transition-colors hover:bg-bg"
              href={filters.withPreference ? '/bookings' : '/bookings?preferred=1'}
            >
              {filters.withPreference ? 'Clear preference filter' : 'With preference'}
            </Link>
            <Link
              className="rounded-xl border border-hairline bg-white px-4 py-2 text-sm text-ink transition-colors hover:bg-bg"
              href={exportHref}
            >
              Export CSV
            </Link>
          </div>
        }
      />

      <BentoTile static className="mb-4 !justify-start">
        <p className="mb-2 text-[11px] uppercase tracking-wider text-muted">Ops presets</p>
        <div className="flex flex-wrap gap-2">
          {BOOKING_FILTER_PRESETS.map((preset) => {
            const active = filters.preset === preset.id;
            return (
              <Link
                key={preset.id}
                href={active ? '/bookings' : bookingPresetHref(preset.id)}
                className={`inline-flex min-h-[40px] items-center rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'border-ink bg-ink text-bg'
                    : 'border-hairline bg-white text-ink hover:bg-bg'
                }`}
              >
                {preset.label}
              </Link>
            );
          })}
        </div>
      </BentoTile>

      <BentoTile static className="mb-6 !justify-start">
        <form className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" method="GET">
          {filters.preset ? <input type="hidden" name="preset" value={filters.preset} /> : null}
          {paging.pageSize !== DEFAULT_BOOKING_PAGE_SIZE ? (
            <input type="hidden" name="limit" value={String(paging.pageSize)} />
          ) : null}
          {paging.sort !== presetDefault.sort ? (
            <input type="hidden" name="sort" value={paging.sort} />
          ) : null}
          {paging.dir !== presetDefault.dir ? (
            <input type="hidden" name="dir" value={paging.dir} />
          ) : null}
          <label className="text-xs text-muted">
            Status
            <Select className="mt-1" name="status" defaultValue={filters.status ?? ''}>
              <option value="">All statuses</option>
              {[
                'pending_match',
                'unmatched',
                'assigned',
                'on_the_way',
                'arrived',
                'in_progress',
                'completed',
                'cancelled',
                'disputed',
              ].map((status) => (
                <option key={status} value={status}>
                  {bookingStatusLabel(status)}
                </option>
              ))}
            </Select>
          </label>
          <label className="text-xs text-muted">
            From
            <Input className="mt-1" type="date" name="from" defaultValue={filters.from} />
          </label>
          <label className="text-xs text-muted">
            To
            <Input className="mt-1" type="date" name="to" defaultValue={filters.to} />
          </label>
          <label className="text-xs text-muted">
            Category
            <Select className="mt-1" name="category" defaultValue={filters.category ?? ''}>
              <option value="">All categories</option>
              {(filterOptions.categories ?? []).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="text-xs text-muted">
            Postcode
            <Input
              className="mt-1"
              name="postcode"
              defaultValue={filters.postcode}
              placeholder="SW1"
            />
          </label>
          <label className="text-xs text-muted">
            Provider
            <Select className="mt-1" name="provider" defaultValue={filters.provider ?? ''}>
              <option value="">All providers</option>
              {(filterOptions.providers ?? []).map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.full_name ?? provider.email}
                </option>
              ))}
            </Select>
          </label>
          <label className="text-xs text-muted">
            Customer
            <Select className="mt-1" name="customer" defaultValue={filters.customer ?? ''}>
              <option value="">All customers</option>
              {(filterOptions.customers ?? []).map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.full_name ?? customer.email}
                </option>
              ))}
            </Select>
          </label>
          {filters.unassigned && <input type="hidden" name="unassigned" value="1" />}
          {filters.withPreference && <input type="hidden" name="preferred" value="1" />}
          <div className="flex items-end gap-2">
            <Button type="submit" className="font-semibold">
              Apply filters
            </Button>
            <Link
              className="rounded-xl border border-hairline bg-white px-4 py-2 text-sm text-ink transition-colors hover:bg-bg"
              href="/bookings"
            >
              Reset
            </Link>
          </div>
        </form>
      </BentoTile>

      <Suspense
        key={listKey}
        fallback={<TableSkeleton rows={paging.pageSize > 50 ? 12 : 8} cols={6} />}
      >
        <BookingsList db={db as any} filters={filters} paging={paging} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
