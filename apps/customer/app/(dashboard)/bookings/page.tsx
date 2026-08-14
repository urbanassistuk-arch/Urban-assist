import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { EmptyState, Button } from '@urban-assist/ui';
import { pence, ukDateTime } from '@urban-assist/lib';
import { StatusPill } from '../../../components/status-pill';

export const dynamic = 'force-dynamic';

// Tab → bookings.status values. "active" includes attention states (unmatched, disputed).
const TABS = {
  active: ['pending_match', 'assigned', 'on_the_way', 'arrived', 'in_progress', 'unmatched', 'disputed'],
  completed: ['completed'],
  cancelled: ['cancelled'],
} as const;
type Tab = keyof typeof TABS;

const EMPTY_COPY: Record<Tab, { title: string; description: string }> = {
  active: { title: 'No active bookings', description: 'Find a service to get started.' },
  completed: { title: 'No completed bookings yet', description: 'Finished jobs will appear here with their invoices.' },
  cancelled: { title: 'No cancelled bookings', description: 'Good news: nothing here.' },
};

export default async function BookingsList(props: { searchParams: Promise<{ tab?: string }> }) {
  const searchParams = await props.searchParams;
  const tab: Tab = Object.hasOwn(TABS, searchParams.tab ?? '') ? (searchParams.tab as Tab) : 'active';
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) {
    redirect('/login');
  }
  const { data: bookings } = await db
    .from('bookings')
    .select('id, short_code, scheduled_at, status, total_pence, provider_service_id, category:service_categories(name), provider:profiles!bookings_provider_id_fkey(full_name)')
    .eq('customer_id', user.id)
    .in('status', [...TABS[tab]])
    .order('scheduled_at', { ascending: false });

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
            className={`tap min-h-10 shrink-0 rounded-full border px-4 py-2 text-sm capitalize transition ${
              t === tab
                ? 'border-ink bg-ink text-white'
                : 'border-hairline bg-white text-muted hover:border-ink hover:text-ink'
            }`}
          >
            {t}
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
                <div className="font-medium text-ink">{b.category?.name ?? 'Service'}</div>
                <div className="mt-1 text-xs text-muted">
                  {ukDateTime(b.scheduled_at)} · {b.provider?.full_name ?? 'Not assigned yet'}
                </div>
                <div className="mt-1 font-mono-utility text-xs text-muted">#{b.short_code}</div>
              </Link>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <StatusPill status={b.status} />
                <div className="font-display text-lg font-bold text-ink">{pence(b.total_pence)}</div>
                {tab === 'completed' && (
                  <div className="flex flex-wrap justify-end gap-2">
                    {!reviewedIds.has(b.id) && (
                      <Link href={`/bookings/${b.id}/rate`}>
                        <Button size="sm" className="min-h-10">Rate</Button>
                      </Link>
                    )}
                    {b.provider_service_id && (
                      <Link href={`/book/${b.provider_service_id}`}>
                        <Button size="sm" variant="outline" className="min-h-10">Book again</Button>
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
