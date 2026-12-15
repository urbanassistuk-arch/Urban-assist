// Chef Requests queue (wireframe S5): speed-to-call is the conversion funnel,
// so requested rows sort first and carry a one-tap Call button. Reads use the
// service role (payout/admin_notes are column-revoked from authenticated);
// requireAdminRole gates the page since service role bypasses RLS.
import Link from 'next/link';
import { createServiceRole } from '@urban-assist/db/server';
import { requireAdminPermission } from '@/lib/admin-auth';
import { ChefHat, ChevronRight, PhoneCall } from 'lucide-react';
import { pence } from '@urban-assist/lib';
import {
  PageHeader,
  TableTile,
  StatusChip,
  statusToneFrom,
  BentoEmpty,
} from '@/components/bento';
import { SLOT_LABELS, STATUSES, STATUS_TABS } from './labels';
import { GOLD_BTN } from './gold';
import { TriageBadges } from './triage-badges';
import { deterministicSignals, toBadges } from '@urban-assist/domain/chef';

export const dynamic = 'force-dynamic';

export default async function ChefRequestsPage(props: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdminPermission('can_manage_bookings');
  const { status } = await props.searchParams;
  const filter = STATUSES.includes(status ?? '') ? status : undefined;

  const db = createServiceRole();
  let query = db
    .from('chef_bookings')
    .select(
      'id, event_date, time_slot, guest_count, cuisine, dishes_count, helpers_count, status, quoted_price_pence, created_at, triage, triage_model, triage_at, customer:profiles(full_name, phone)',
    )
    .order('created_at', { ascending: false })
    .limit(100);
  if (filter) query = query.eq('status', filter);
  const { data } = await query;

  // requested rows first — the queue's whole job is "call the new ones now".
  const rows = (data ?? []).sort(
    (a, b) => Number(b.status === 'requested') - Number(a.status === 'requested'),
  );
  const newCount = rows.filter((r) => r.status === 'requested').length;

  return (
    <div>
      <PageHeader
        title="Chef Requests"
        subtitle={`${rows.length} shown · ${newCount} waiting for a call.`}
        action={<ChefHat className="h-5 w-5 text-muted" aria-hidden />}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Link
          href="/chef-requests"
          className={`rounded-full border px-3 py-1.5 text-[12px] font-bold transition ${
            !filter ? 'border-ink bg-ink text-white' : 'border-hairline bg-white text-ink hover:border-accent'
          }`}
        >
          All
        </Link>
        {STATUS_TABS.map((t) => (
          <Link
            key={t.value}
            href={`/chef-requests?status=${t.value}`}
            className={`rounded-full border px-3 py-1.5 text-[12px] font-bold transition ${
              filter === t.value ? 'border-ink bg-ink text-white' : 'border-hairline bg-white text-ink hover:border-accent'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <TableTile>
          <BentoEmpty icon={ChefHat} message="No chef requests yet." />
        </TableTile>
      ) : (
        <TableTile>
          {rows.map((r) => {
            const customer = (r as any).customer;
            return (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 px-5 py-3 min-h-[44px] hover:bg-bg/60 transition-colors"
              >
                <Link href={`/chef-requests/${r.id}`} className="min-w-0 flex-1">
                  <p className="font-medium text-ink text-sm truncate">
                    #{r.id.slice(0, 8).toUpperCase()} — {customer?.full_name ?? 'Customer'} · {r.guest_count} guests
                  </p>
                  <p className="text-xs text-muted font-mono mt-0.5">
                    {new Date(r.event_date).toLocaleDateString('en-GB')}
                    {' · '}
                    {(r.cuisine ?? []).join(', ') || 'cuisine TBC'} · {r.dishes_count} dishes
                    {' · '}
                    {SLOT_LABELS[r.time_slot] ?? r.time_slot}
                    {r.quoted_price_pence != null ? ` · quoted ${pence(r.quoted_price_pence)}` : ''}
                  </p>
                  <span className="mt-1.5 block">
                    <TriageBadges
                      badges={toBadges(
                        (r as { triage?: { answers?: unknown } }).triage?.answers ?? null,
                        deterministicSignals(r as never),
                      )}
                    />
                  </span>
                </Link>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusChip tone={statusToneFrom(r.status)}>
                    {r.status === 'requested' ? 'new' : r.status}
                  </StatusChip>
                  {r.status === 'requested' && customer?.phone && (
                    <a
                      href={`tel:${customer.phone}`}
                      className={`tap inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-extrabold ${GOLD_BTN}`}
                    >
                      <PhoneCall className="h-3 w-3" aria-hidden /> Call
                    </a>
                  )}
                  <Link href={`/chef-requests/${r.id}`} aria-label="Open request">
                    <ChevronRight className="h-4 w-4 text-muted shrink-0" aria-hidden />
                  </Link>
                </div>
              </div>
            );
          })}
        </TableTile>
      )}
    </div>
  );
}
