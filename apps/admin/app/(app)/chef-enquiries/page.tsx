import Link from 'next/link';
import { getSupabaseServer } from '@urban-assist/db/server';
import { ChefHat, ChevronRight } from 'lucide-react';
import { pence } from '@urban-assist/lib';
import {
  PageHeader,
  TableTile,
  StatusChip,
  statusToneFrom,
  BentoEmpty,
} from '@/components/bento';
import { EVENT_TYPE_LABELS, STATUSES } from './labels';

export const dynamic = 'force-dynamic';

export default async function ChefEnquiriesPage(props: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await props.searchParams;
  const filter = STATUSES.includes(status ?? '') ? status : undefined;

  const db = await getSupabaseServer();
  let query = db
    .from('chef_enquiries')
    .select('id, event_type, event_date, guest_count, budget_indication, status, quoted_price_pence, created_at, customer:profiles!chef_enquiries_customer_id_fkey(full_name, phone)')
    .order('created_at', { ascending: false })
    .limit(100);
  if (filter) query = query.eq('status', filter);
  const { data: enquiries } = await query;

  const count = enquiries?.length ?? 0;
  const newCount = enquiries?.filter((e) => e.status === 'new').length ?? 0;

  return (
    <div>
      <PageHeader
        title="Chef Enquiries"
        subtitle={`${count} shown · ${newCount} awaiting a call.`}
        action={<ChefHat className="h-5 w-5 text-muted" aria-hidden />}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Link
          href="/chef-enquiries"
          className={`rounded-full border px-3 py-1.5 text-[12px] font-bold transition ${
            !filter ? 'border-ink bg-ink text-white' : 'border-hairline bg-white text-ink hover:border-accent'
          }`}
        >
          All
        </Link>
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/chef-enquiries?status=${s}`}
            className={`rounded-full border px-3 py-1.5 text-[12px] font-bold capitalize transition ${
              filter === s ? 'border-ink bg-ink text-white' : 'border-hairline bg-white text-ink hover:border-accent'
            }`}
          >
            {s}
          </Link>
        ))}
      </div>

      {!enquiries || enquiries.length === 0 ? (
        <TableTile>
          <BentoEmpty icon={ChefHat} message="No chef enquiries yet." />
        </TableTile>
      ) : (
        <TableTile>
          {enquiries.map((e) => (
            <Link
              key={e.id}
              href={`/chef-enquiries/${e.id}`}
              className="flex items-center justify-between gap-3 px-5 py-3 min-h-[44px] hover:bg-bg/60 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink text-sm truncate">
                  {(e as any).customer?.full_name ?? 'Customer'} — {EVENT_TYPE_LABELS[e.event_type] ?? e.event_type}, {e.guest_count} guests
                </p>
                <p className="text-xs text-muted font-mono mt-0.5">
                  Event {new Date(e.event_date).toLocaleDateString('en-GB')}
                  {' · '}
                  {(e as any).customer?.phone ?? 'no phone'}
                  {' · '}
                  {e.quoted_price_pence != null ? pence(e.quoted_price_pence) : e.budget_indication ?? 'no budget given'}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <StatusChip tone={statusToneFrom(e.status)}>{e.status}</StatusChip>
                <ChevronRight className="h-4 w-4 text-muted shrink-0" aria-hidden />
              </div>
            </Link>
          ))}
        </TableTile>
      )}
    </div>
  );
}
