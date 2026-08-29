import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { ChevronLeft, PhoneCall } from 'lucide-react';
import { pence } from '@urban-assist/lib';
import { PageHeader, TableTile, StatusChip, statusToneFrom } from '@/components/bento';
import { EVENT_TYPE_LABELS, STATUSES } from '../labels';
import { updateChefEnquiry } from './actions';

export const dynamic = 'force-dynamic';

const ERROR_MESSAGES: Record<string, string> = {
  invalid: 'Invalid submission — nothing was saved.',
  invalid_price: 'The quote must be a positive amount in pounds.',
  needs_price: 'Set a quoted price before marking the enquiry confirmed or completed.',
  save_failed: 'Could not save — try again.',
};

export default async function ChefEnquiryDetailPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const [{ id }, { error: errorKey, saved }] = await Promise.all([props.params, props.searchParams]);

  const db = await getSupabaseServer();
  const { data: enquiry } = await db
    .from('chef_enquiries')
    .select('*, customer:profiles!chef_enquiries_customer_id_fkey(full_name, phone, email)')
    .eq('id', id)
    .maybeSingle();

  if (!enquiry) notFound();
  const customer = (enquiry as any).customer;

  const facts: Array<[string, string]> = [
    ['Occasion', EVENT_TYPE_LABELS[enquiry.event_type] ?? enquiry.event_type],
    ['Event date', new Date(enquiry.event_date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })],
    ['Guests', String(enquiry.guest_count)],
    ['Budget indication', enquiry.budget_indication ?? '—'],
    ['Cuisine preferences', enquiry.cuisine_preferences ?? '—'],
    ['Dietary requirements', enquiry.dietary_requirements ?? '—'],
    ['Postcode', enquiry.postcode ?? '—'],
    ['Customer notes', enquiry.notes ?? '—'],
    ['Received', new Date(enquiry.created_at).toLocaleString('en-GB')],
  ];

  return (
    <div>
      <Link href="/chef-enquiries" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ChevronLeft className="h-4 w-4" aria-hidden /> All enquiries
      </Link>

      <PageHeader
        title={`Enquiry #${enquiry.id.slice(0, 8).toUpperCase()}`}
        subtitle={`${customer?.full_name ?? 'Customer'} · ${EVENT_TYPE_LABELS[enquiry.event_type] ?? enquiry.event_type}`}
        action={<StatusChip tone={statusToneFrom(enquiry.status)}>{enquiry.status}</StatusChip>}
      />

      {saved && (
        <p className="mb-4 rounded-xl border border-hairline bg-white px-4 py-3 text-sm font-medium text-success-deep shadow-card">
          Saved.
        </p>
      )}
      {errorKey && (
        <p className="mb-4 rounded-xl border border-danger/30 bg-white px-4 py-3 text-sm font-medium text-danger shadow-card">
          {ERROR_MESSAGES[errorKey] ?? ERROR_MESSAGES.save_failed}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          {/* The call is the whole workflow — phone number leads. */}
          <TableTile>
            <div className="px-5 py-4">
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted">Call the customer</p>
              <p className="mt-1 text-lg font-extrabold text-ink">{customer?.full_name ?? 'Customer'}</p>
              <a
                href={customer?.phone ? `tel:${customer.phone}` : undefined}
                className="mt-2 inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white"
              >
                <PhoneCall className="h-4 w-4" aria-hidden />
                {customer?.phone ?? 'No phone on file'}
              </a>
              {customer?.email && <p className="mt-2 text-xs text-muted font-mono">{customer.email}</p>}
            </div>
          </TableTile>

          <TableTile>
            {facts.map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4 px-5 py-3">
                <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-muted">{label}</span>
                <span className="text-right text-sm text-ink">{value}</span>
              </div>
            ))}
          </TableTile>
        </div>

        <TableTile>
          <form action={updateChefEnquiry} className="space-y-4 px-5 py-4">
            <input type="hidden" name="id" value={enquiry.id} />
            <div>
              <label htmlFor="enquiry-status" className="mb-1 block text-xs font-bold uppercase tracking-wide text-muted">
                Status
              </label>
              <select
                id="enquiry-status"
                name="status"
                defaultValue={enquiry.status}
                className="tap w-full rounded-xl border border-hairline bg-white px-3 py-2 text-sm capitalize focus:border-accent focus:outline-none"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="enquiry-quote" className="mb-1 block text-xs font-bold uppercase tracking-wide text-muted">
                Quoted price (£)
              </label>
              <input
                id="enquiry-quote"
                name="quoted_pounds"
                type="number"
                min={1}
                step="0.01"
                inputMode="decimal"
                defaultValue={enquiry.quoted_price_pence != null ? (enquiry.quoted_price_pence / 100).toFixed(2) : ''}
                placeholder="Agreed on the call, e.g. 450"
                className="w-full rounded-xl border border-hairline bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none"
              />
              {enquiry.quoted_price_pence != null && (
                <p className="mt-1 text-xs text-muted">Currently {pence(enquiry.quoted_price_pence)}</p>
              )}
            </div>
            <div>
              <label htmlFor="enquiry-notes" className="mb-1 block text-xs font-bold uppercase tracking-wide text-muted">
                Admin notes
              </label>
              <textarea
                id="enquiry-notes"
                name="admin_notes"
                rows={5}
                maxLength={2000}
                defaultValue={enquiry.admin_notes ?? ''}
                placeholder="Call summary, menu agreed, chef arranged…"
                className="w-full resize-none rounded-xl border border-hairline bg-white p-3 text-sm focus:border-accent focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="tap w-full rounded-xl bg-ink px-4 py-2.5 text-sm font-bold text-white transition active:scale-[0.99]"
            >
              Save
            </button>
            <p className="text-center text-[11px] text-muted">
              Confirmed and completed require a quoted price.
            </p>
          </form>
        </TableTile>
      </div>
    </div>
  );
}
