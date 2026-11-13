import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { Badge, EmptyState, LinkButton } from '@urban-assist/ui';
import { pence, ukDate, ukDateTime } from '@urban-assist/lib';
import { StatusPill } from '../../../components/status-pill';
import {
  bookingBelongsToTab,
  CHEF_TAB_STATUSES,
  chefStatusDisplay,
  sortByDateDesc,
  type CustomerBookingTab,
} from '../../../lib/customer-display';
import { TIME_SLOTS } from '../../../lib/chef';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your bookings' };

// Tab → bookings.status values. "active" includes attention states (unmatched, disputed).
const TABS: Record<CustomerBookingTab, readonly string[]> = {
  active: ['pending_match', 'assigned', 'on_the_way', 'arrived', 'in_progress', 'unmatched', 'disputed'],
  completed: ['completed'],
  cancelled: ['cancelled', 'unmatched'],
};
type Tab = CustomerBookingTab;

const EMPTY_COPY: Record<Tab, { title: string; description: string }> = {
  active: { title: 'No active bookings', description: 'Find a service to get started.' },
  completed: { title: 'No completed bookings yet', description: 'Finished jobs will appear here with their invoices.' },
  cancelled: { title: 'No closed bookings', description: 'Cancelled and unmatched requests will appear here.' },
};

const TAB_LABELS: Record<Tab, string> = {
  active: 'Active',
  completed: 'Completed',
  cancelled: 'Closed',
};

export default async function BookingsList(props: { searchParams: Promise<{ tab?: string }> }) {
  const searchParams = await props.searchParams;
  const tab: Tab = Object.hasOwn(TABS, searchParams.tab ?? '') ? (searchParams.tab as Tab) : 'active';
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) {
    redirect('/login');
  }
  const [{ data: fetchedBookings }, { data: fetchedChef }] = await Promise.all([
    db
      .from('bookings')
      .select('id, short_code, scheduled_at, status, total_pence, provider_service_id, service_sku_id, category:service_categories(name), sku:service_skus(name), provider_service:provider_services(title), provider:profiles!bookings_provider_id_fkey(full_name), items:booking_items(name)')
      .eq('customer_id', user.id)
      .in('status', [...TABS[tab]])
      .order('scheduled_at', { ascending: false }),
    // Chef requests live in their own table. Explicit columns only: the
    // column grants make select('*') fail with 42501.
    db
      .from('chef_bookings')
      .select('id, status, event_date, time_slot, guest_count, quoted_price_pence, assigned_chef')
      .eq('customer_id', user.id)
      .in('status', [...CHEF_TAB_STATUSES[tab]]),
  ]);
  const bookings = (fetchedBookings ?? []).filter((booking: any) =>
    bookingBelongsToTab(tab, booking.status, booking.scheduled_at),
  );
  const chefBookings = fetchedChef ?? [];
  const rows = sortByDateDesc([
    ...bookings.map((b: any) => ({ kind: 'service' as const, sortAt: b.scheduled_at as string, b })),
    ...chefBookings.map((c) => ({ kind: 'chef' as const, sortAt: c.event_date, c })),
  ]);

  // Which completed bookings the customer already reviewed (drives the "Rate" nudge).
  let reviewedIds = new Set<string>();
  if (tab === 'completed' && bookings?.length) {
    const { data: reviews } = await db
      .from('reviews')
      .select('booking_id')
      .eq('author_id', user.id)
      .in('booking_id', bookings.map((b: any) => b.id));
    reviewedIds = new Set((reviews ?? []).map((r: any) => r.booking_id));
  }
  let chefReviewedIds = new Set<string>();
  if (tab === 'completed' && chefBookings.length) {
    const { data: chefReviews } = await db
      .from('chef_reviews')
      .select('chef_booking_id')
      .in('chef_booking_id', chefBookings.map((c) => c.id));
    chefReviewedIds = new Set((chefReviews ?? []).map((r) => r.chef_booking_id));
  }

  return (
    <div className="space-y-4 py-2 pb-4">
      <header>
        <h1 className="font-display text-2xl font-bold text-ink">Your bookings</h1>
        <p className="mt-1 text-sm text-muted">Track upcoming work and revisit past services.</p>
      </header>

      <div className="flex gap-2 overflow-x-auto scrollbar-none">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <Link
            key={t}
            href={t === 'active' ? '/bookings' : `/bookings?tab=${t}`}
            aria-current={t === tab ? 'page' : undefined}
            className={`tap shrink-0 rounded-full border px-4 py-2 text-sm capitalize transition ${
              t === tab
                ? 'border-ink bg-ink text-bg'
                : 'border-hairline bg-white text-muted hover:border-ink hover:text-ink'
            }`}
          >
            {TAB_LABELS[t]}
          </Link>
        ))}
      </div>

      {!rows.length ? (
        <EmptyState
          art="no-bookings"
          title={EMPTY_COPY[tab].title}
          description={EMPTY_COPY[tab].description}
          action={tab === 'active' ? <LinkButton href="/">Find a service</LinkButton> : undefined}
        />
      ) : (
        <ul className="divide-y divide-hairline rounded-2xl border border-hairline bg-white">
          {rows.map((row) => {
            if (row.kind === 'chef') {
              const c = row.c;
              const s = chefStatusDisplay(c.status);
              return (
                <li key={`chef-${c.id}`} className="flex items-start gap-4 px-4 py-3.5 transition-colors hover:bg-bg/60">
                  <Link href={`/bookings/chef/${c.id}`} className="min-w-0 flex-1">
                    <div className="font-medium text-ink">Chef on Demand</div>
                    <div className="mt-1 text-xs text-muted">
                      {[
                        ukDate(c.event_date),
                        TIME_SLOTS.find((t) => t.value === c.time_slot)?.label ?? c.time_slot,
                        `${c.guest_count} guests`,
                        c.assigned_chef ?? 'Chef to be assigned',
                      ].join(' · ')}
                    </div>
                    <div className="mt-1 font-mono-utility text-xs text-muted">#{c.id.slice(0, 8).toUpperCase()}</div>
                  </Link>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <Badge tone={s.tone}>{s.label}</Badge>
                    <div className="font-display text-lg font-bold text-ink">
                      {c.quoted_price_pence != null ? pence(c.quoted_price_pence) : <span className="text-sm font-medium text-muted">Quote pending</span>}
                    </div>
                    {tab === 'completed' && !chefReviewedIds.has(c.id) && (
                      <LinkButton href={`/bookings/chef/${c.id}#rate`} size="sm">Rate</LinkButton>
                    )}
                  </div>
                </li>
              );
            }
            const b = row.b;
            return (
            <li key={b.id} className="flex items-start gap-4 px-4 py-3.5 transition-colors hover:bg-bg/60">
              <Link href={`/bookings/${b.id}`} className="min-w-0 flex-1">
                <div className="font-medium text-ink">
                  {b.items?.length > 1
                    ? b.items.map((i: any) => i.name).join(' + ')
                    : b.sku?.name ?? b.provider_service?.title ?? b.category?.name ?? 'Service'}
                </div>
                <div className="mt-1 text-xs text-muted">
                  {[
                    b.category?.name,
                    ukDateTime(b.scheduled_at),
                    b.provider?.full_name ?? 'Not assigned yet',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                <div className="mt-1 font-mono-utility text-xs text-muted">#{b.short_code}</div>
              </Link>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <StatusPill status={b.status} scheduledAt={b.scheduled_at} />
                <div className="font-display text-lg font-bold text-ink">{pence(b.total_pence)}</div>
                {tab === 'completed' && (
                  <div className="flex flex-wrap justify-end gap-2">
                    {!reviewedIds.has(b.id) && (
                      <LinkButton href={`/bookings/${b.id}/rate`} size="sm">Rate</LinkButton>
                    )}
                    {b.provider_service_id && (
                      <LinkButton href={`/book/${b.provider_service_id}`} size="sm" variant="outline">Book again</LinkButton>
                    )}
                  </div>
                )}
              </div>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
