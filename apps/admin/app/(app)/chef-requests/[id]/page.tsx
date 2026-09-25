// Chef request detail (wireframe S6): left column is the admin's call script
// (read-only customer submission), right column is the action zone — call,
// quote, payout, margin (internal only, annotation 13), notes.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import { createServiceRole } from '@urban-assist/db/server';
import { requireAdminRole } from '@/lib/admin-auth';
import { ChevronLeft, PhoneCall } from 'lucide-react';
import { pence } from '@urban-assist/lib';
import { PageHeader, TableTile, StatusChip, statusToneFrom } from '@/components/bento';
import { deterministicSignals, runChefTriage, toBadges } from '@urban-assist/domain/chef';
import { EVENT_TYPE_LABELS, SLOT_LABELS, VENUE_LABELS } from '../labels';
import { GOLD_BORDER, GOLD_BTN, GOLD_FOCUS, GOLD_HAIRLINE, GOLD_PANEL, GOLD_TEXT } from '../gold';
import { TriageBadges } from '../triage-badges';
import { updateChefRequest, updateChefRequestWithIntent } from './actions';

export const dynamic = 'force-dynamic';

const ERROR_MESSAGES: Record<string, string> = {
  invalid_price: 'Prices must be positive amounts in pounds.',
  needs_price: 'Set a quoted price before sending a quote or confirming.',
  negative_margin: 'Chef payout cannot be higher than the quoted price.',
  bad_transition: 'That action is not allowed from the current status — reload to see the latest.',
  invalid: 'Some fields were invalid — check them and try again.',
  save_failed: 'Could not save — try again.',
};

const GOLD_LABEL = `mb-1 block text-xs font-bold uppercase tracking-wide ${GOLD_TEXT}`;
const INPUT = `w-full rounded-xl border border-hairline bg-white px-3 py-2 text-sm ${GOLD_FOCUS} focus:outline-none`;

export default async function ChefRequestDetailPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireAdminRole();
  const [{ id }, { error: errorKey, saved }] = await Promise.all([props.params, props.searchParams]);

  const db = createServiceRole();
  const { data: r } = await db
    .from('chef_bookings')
    .select('*, customer:profiles(full_name, phone, email)')
    .eq('id', id)
    .maybeSingle();

  if (!r) notFound();
  const customer = (r as any).customer;

  // Backfill for pre-feature rows. triage is null means "never tried, skipped,
  // or failed" — indistinguishably, by design. NOT awaited: awaiting would make
  // the admin sit through the full 4s timeout on every view of a row that keeps
  // failing. Badges appear on the next load.
  if ((r as any).triage == null) {
    after(() => runChefTriage(id));
  }

  const badges = toBadges(
    ((r as any).triage?.answers ?? null) as never,
    deterministicSignals(r as never),
  );

  const facts: Array<[string, string]> = [
    ['Event', `${EVENT_TYPE_LABELS[r.event_type] ?? r.event_type} · ${new Date(r.event_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`],
    ['Slot', SLOT_LABELS[r.time_slot] ?? r.time_slot],
    ['Guests', String(r.guest_count)],
    ['Cuisine', (r.cuisine ?? []).join(', ') || '—'],
    ['Dishes', String(r.dishes_count)],
    ['Venue', VENUE_LABELS[r.venue_type] ?? r.venue_type],
    ['Address', r.address || '—'],
    ['Helper', r.helpers_count > 0 ? `+${r.helpers_count} requested` : 'No'],
    ['Dietary', r.dietary_requirements ?? '—'],
    ['Notes', r.notes ?? '—'],
    ['Received', new Date(r.created_at).toLocaleString('en-GB')],
  ];
  if (r.assigned_chef) facts.push(['Assigned chef', r.assigned_chef]);

  const margin =
    r.quoted_price_pence != null && r.chef_payout_pence != null
      ? r.quoted_price_pence - r.chef_payout_pence
      : null;

  return (
    <div>
      <Link href="/chef-requests" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ChevronLeft className="h-4 w-4" aria-hidden /> All requests
      </Link>

      <PageHeader
        title={`Request #${r.id.slice(0, 8).toUpperCase()} — ${customer?.full_name ?? 'Customer'}`}
        subtitle={`${(r.cuisine ?? []).join(', ') || 'Cuisine TBC'} · ${r.guest_count} guests`}
        action={
          <StatusChip tone={statusToneFrom(r.status)}>
            {r.status === 'requested' ? 'new' : r.status}
          </StatusChip>
        }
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
        {/* Left: the call script (annotation 11) */}
        <TableTile>
          <div className="px-5 pt-4">
            <p className="text-[11px] font-bold uppercase tracking-widest text-muted">
              Customer requirements (from app form)
            </p>
          </div>
          {/* Triage badges sit BESIDE the raw dietary and notes rows below —
              never instead of them. Derived at render, so a threshold change
              re-applies and the short-notice day count cannot go stale. */}
          <div className="px-5 pb-3 pt-3">
            <TriageBadges badges={badges} />
          </div>
          {facts.map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-4 px-5 py-2.5">
              <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-muted">{label}</span>
              <span className="whitespace-pre-wrap text-right text-sm text-ink">{value}</span>
            </div>
          ))}
        </TableTile>

        {/* Right: quote builder (annotations 12 + 13) */}
        <div className={`rounded-2xl border-2 p-5 ${GOLD_PANEL}`}>
          <p className={`text-[11px] font-bold uppercase tracking-widest ${GOLD_TEXT}`}>
            Quote builder (after call)
          </p>

          <a
            href={customer?.phone ? `tel:${customer.phone}` : undefined}
            className="tap mt-3 flex items-center justify-center gap-2 rounded-xl border-2 border-success-deep bg-white px-4 py-2.5 text-sm font-extrabold text-success-deep"
          >
            <PhoneCall className="h-4 w-4" aria-hidden />
            Call {customer?.full_name?.split(' ')[0] ?? 'customer'} — {customer?.phone ?? 'no phone on file'}
          </a>

          <form action={updateChefRequest} className="mt-4 space-y-4">
            <input type="hidden" name="id" value={r.id} />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="req-quote" className={GOLD_LABEL}>Quoted price (£)</label>
                <input
                  id="req-quote"
                  name="quoted_pounds"
                  type="number"
                  min={1}
                  step="0.01"
                  inputMode="decimal"
                  defaultValue={r.quoted_price_pence != null ? (r.quoted_price_pence / 100).toFixed(2) : ''}
                  placeholder="e.g. 450"
                  className={`${INPUT} border-2 ${GOLD_BORDER} font-mono-utility font-extrabold`}
                />
              </div>
              <div>
                <label htmlFor="req-payout" className={GOLD_LABEL}>Chef payout (£)</label>
                <input
                  id="req-payout"
                  name="payout_pounds"
                  type="number"
                  min={1}
                  step="0.01"
                  inputMode="decimal"
                  defaultValue={r.chef_payout_pence != null ? (r.chef_payout_pence / 100).toFixed(2) : ''}
                  placeholder="e.g. 320"
                  className={INPUT}
                />
              </div>
            </div>

            {/* Internal-only margin — never in any customer-facing query;
                chef_payout_pence/admin_notes are column-revoked from authenticated. */}
            <p className={`rounded-lg border border-dashed bg-white px-3 py-2 text-[12px] text-ink ${GOLD_HAIRLINE}`}>
              {margin != null ? (
                <>
                  Chef payout {pence(r.chef_payout_pence!)} → <strong>Platform margin {pence(margin)}
                  {r.quoted_price_pence ? ` (~${Math.round((margin / r.quoted_price_pence) * 100)}%)` : ''}</strong>
                </>
              ) : (
                'Margin appears once both prices are saved. Internal only — never shown to the customer.'
              )}
            </p>

            <div>
              <label htmlFor="req-summary" className={GOLD_LABEL}>Quote summary (shown to customer)</label>
              <input
                id="req-summary"
                name="quote_summary"
                maxLength={200}
                defaultValue={r.quote_summary ?? ''}
                placeholder="e.g. Chef + 1 helper · 6 dishes · ~4 hrs · incl. cleanup"
                className={INPUT}
              />
            </div>

            <div>
              <label htmlFor="req-chef" className={GOLD_LABEL}>Assigned chef (optional)</label>
              <input
                id="req-chef"
                name="assigned_chef"
                maxLength={120}
                defaultValue={r.assigned_chef ?? ''}
                placeholder="e.g. 'Chef Rahul' or 'TBD'"
                className={INPUT}
              />
            </div>

            <div>
              <label htmlFor="req-notes" className={GOLD_LABEL}>Internal notes / call log</label>
              <textarea
                id="req-notes"
                name="admin_notes"
                rows={4}
                maxLength={4000}
                defaultValue={r.admin_notes ?? ''}
                placeholder="Call summary, menu agreed, follow-ups…"
                className={`${INPUT} resize-none`}
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                formAction={updateChefRequestWithIntent.bind(null, 'send_quote')}
                className={`tap flex-1 rounded-xl px-4 py-2.5 text-sm font-extrabold transition active:scale-[0.99] ${GOLD_BTN}`}
              >
                Send Quote → QUOTED
              </button>
              <button
                type="submit"
                formAction={updateChefRequestWithIntent.bind(null, 'confirm')}
                className="tap flex-1 rounded-xl border-2 border-ink bg-white px-4 py-2.5 text-sm font-extrabold text-ink transition active:scale-[0.99]"
              >
                Mark CONFIRMED
              </button>
            </div>
            <div className="flex items-center justify-between">
              <button type="submit" formAction={updateChefRequestWithIntent.bind(null, 'save')} className="tap text-[12px] font-bold text-ink underline">
                Save without status change
              </button>
              <span className="flex gap-3">
                <button type="submit" formAction={updateChefRequestWithIntent.bind(null, 'complete')} className="tap text-[12px] font-medium text-muted underline">
                  Mark completed
                </button>
                <button type="submit" formAction={updateChefRequestWithIntent.bind(null, 'cancel')} className="tap text-[12px] font-medium text-danger underline">
                  Cancel request
                </button>
              </span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
