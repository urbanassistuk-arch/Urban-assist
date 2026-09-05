import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { EmptyState, Button } from '@urban-assist/ui';
import { pence, ukDateTime } from '@urban-assist/lib';
import { StatusPill } from '../../../components/status-pill';
import { bookingBelongsToTab, type CustomerBookingTab } from '../../../lib/customer-display';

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
  const { data: fetchedBookings } = await db
    .from('bookings')
    .select('id, short_code, scheduled_at, status, total_pence, provider_service_id, service_sku_id, category:service_categories(name), sku:service_skus(name), provider_service:provider_services(title), provider:profiles!bookings_provider_id_fkey(full_name), items:booking_items(name)')
    .eq('customer_id', user.id)
    .in('status', [...TABS[tab]])
    .order('scheduled_at', { ascending: false });
  const bookings = (fetchedBookings ?? []).filter((booking: any) =>
    bookingBelongsToTab(tab, booking.status, booking.scheduled_at),
  );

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

      {!bookings?.length ? (
        <EmptyState
          title={EMPTY_COPY[tab].title}
          description={EMPTY_COPY[tab].description}
          action={tab === 'active' ? <Link href="/"><Button>Find a service</Button></Link> : undefined}
        />
      ) : (
        <ul className="divide-y divide-hairline rounded-2xl border border-hairline bg-white">
          {bookings.map((b: any) => (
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
                      <Link href={`/bookings/${b.id}/rate`}>
                        <Button size="sm">Rate</Button>
                      </Link>
                    )}
                    {b.provider_service_id && (
                      <Link href={`/book/${b.provider_service_id}`}>
                        <Button size="sm" variant="outline">Book again</Button>
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
