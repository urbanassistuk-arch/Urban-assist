// Transactional email for the moments that need one: a booking gets a
// provider, a provider gets a job, ops get a support ticket, a chef quote is
// ready for the customer.
//
// Every function here is best-effort and NEVER throws. They are called from
// inside the offer-accept lock and from route handlers that have already
// committed their write — an email failure must not turn a successful accept
// or ticket into an error for the user. Failures are logged and swallowed.
//
// ponytail: no template engine. One `layout()` and three composers.
import type { SupabaseClient } from '@supabase/supabase-js';
import { sendEmail } from '@urban-assist/integrations/resend';
import { pence, ukDateTime } from '@urban-assist/utils';

const BRAND = 'Urban Assist';

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

/** Minimal inline-styled shell. Email clients strip <style>, so styles are inline. */
function layout(
  heading: string,
  rows: Array<[string, string]>,
  footer?: string,
  cta?: { label: string; href: string },
): string {
  const cells = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:6px 16px 6px 0;color:#6b6560;font-size:14px;">${esc(label)}</td>` +
        `<td style="padding:6px 0;color:#1c1917;font-size:14px;font-weight:600;">${esc(value)}</td></tr>`,
    )
    .join('');
  return [
    '<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1c1917;">',
    `<h1 style="font-size:20px;margin:0 0 16px;">${esc(heading)}</h1>`,
    `<table role="presentation" cellpadding="0" cellspacing="0">${cells}</table>`,
    cta
      ? `<p style="margin:24px 0 0;"><a href="${esc(cta.href)}" style="background:#1c1917;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700;display:inline-block;">${esc(cta.label)}</a></p>`
      : '',
    footer ? `<p style="margin:20px 0 0;font-size:13px;color:#6b6560;">${esc(footer)}</p>` : '',
    `<p style="margin:24px 0 0;font-size:12px;color:#a8a29e;">${BRAND}</p>`,
    '</div>',
  ].join('');
}

function plain(
  heading: string,
  rows: Array<[string, string]>,
  footer?: string,
  cta?: { label: string; href: string },
): string {
  return [
    heading,
    '',
    ...rows.map(([l, v]) => `${l}: ${v}`),
    cta ? `\n${cta.label}: ${cta.href}` : '',
    footer ? `\n${footer}` : '',
  ]
    .join('\n')
    .trim();
}

/** Logs a delivery failure without ever echoing the recipient or body. */
async function report(kind: string, pending: ReturnType<typeof sendEmail>): Promise<void> {
  const result = await pending;
  if (!result.ok) console.error(`[email] ${kind} not delivered: ${result.error}`);
}

interface BookingEmailRow {
  short_code: string | null;
  scheduled_at: string;
  total_pence: number;
  payment_method: string;
  customer_id: string;
  provider_id: string | null;
  service_categories: { name: string } | { name: string }[] | null;
}

function categoryName(row: BookingEmailRow): string {
  const c = Array.isArray(row.service_categories)
    ? row.service_categories[0]
    : row.service_categories;
  return c?.name ?? 'Your booking';
}

/**
 * Sends both halves of an assignment: confirmation to the customer, job details
 * to the provider. `admin` must be a service-role client — profiles.email is not
 * readable by the anon or authenticated roles (migration 20260901091221).
 */
export async function emailBookingAssigned(admin: SupabaseClient, bookingId: string): Promise<void> {
  try {
    const { data: booking } = await admin
      .from('bookings')
      .select(
        'short_code, scheduled_at, total_pence, payment_method, customer_id, provider_id, service_categories(name)',
      )
      .eq('id', bookingId)
      .maybeSingle();
    if (!booking) return;

    const row = booking as unknown as BookingEmailRow;
    if (!row.provider_id) return;

    const { data: people } = await admin
      .from('profiles')
      .select('id, email, full_name')
      .in('id', [row.customer_id, row.provider_id]);

    type Person = { id: string; email: string | null; full_name: string | null };
    const byId = new Map<string, Person>(((people ?? []) as Person[]).map((p) => [p.id, p]));
    const customer = byId.get(row.customer_id);
    const provider = byId.get(row.provider_id);

    const ref = row.short_code ?? bookingId.slice(0, 8).toUpperCase();
    const when = ukDateTime(row.scheduled_at);
    const service = categoryName(row);
    const payment = row.payment_method === 'cash' ? 'Cash on completion' : 'Card';

    // Most customers sign in by phone and never add an email, so a missing
    // address is the normal case — skip silently rather than log a failure.
    if (customer?.email) {
      const rows: Array<[string, string]> = [
        ['Reference', `#${ref}`],
        ['Service', service],
        ['When', when],
        ['Total', pence(row.total_pence)],
        ['Payment method', payment],
      ];
      if (provider?.full_name) rows.splice(2, 0, ['Your pro', provider.full_name]);
      const heading = 'Your booking is confirmed';
      await report(
        'booking.confirmed',
        sendEmail({
          to: customer.email,
          subject: `Booking #${ref} confirmed — ${service}`,
          html: layout(
            heading,
            rows,
            'You can message or call your pro from the app once the job is close.',
          ),
          text: plain(heading, rows),
        }),
      );
    }

    if (provider?.email) {
      const rows: Array<[string, string]> = [
        ['Reference', `#${ref}`],
        ['Service', service],
        ['When', when],
        ['Customer pays', pence(row.total_pence)],
        ['Payment method', payment],
      ];
      const heading = 'New job assigned to you';
      await report(
        'booking.assigned',
        sendEmail({
          to: provider.email,
          subject: `Job #${ref} assigned — ${when}`,
          html: layout(heading, rows, 'Full address and customer contact are in the app.'),
          text: plain(heading, rows),
        }),
      );
    }
  } catch (err) {
    console.error('[email] booking assigned failed', err instanceof Error ? err.message : err);
  }
}

interface ChefQuoteRow {
  customer_id: string;
  event_date: string;
  quoted_price_pence: number | null;
  quote_summary: string | null;
  assigned_chef: string | null;
}

/**
 * Tells the customer their private-chef quote is ready. Reads the persisted
 * row (not the form) so the email matches what the accept button will confirm.
 * `quoteUrl` is the customer-app page for this booking; the caller owns the
 * base-URL decision. `admin` must be a service-role client (profiles.email).
 */
export async function emailChefQuote(
  admin: SupabaseClient,
  bookingId: string,
  quoteUrl: string,
): Promise<void> {
  try {
    const { data: booking } = await admin
      .from('chef_bookings')
      .select('customer_id, event_date, quoted_price_pence, quote_summary, assigned_chef')
      .eq('id', bookingId)
      .maybeSingle();
    const row = booking as unknown as ChefQuoteRow | null;
    if (!row || row.quoted_price_pence == null) return;

    const { data: customer } = await admin
      .from('profiles')
      .select('email, full_name')
      .eq('id', row.customer_id)
      .maybeSingle<{ email: string | null; full_name: string | null }>();
    // Phone-first sign-in: no email is the normal case, not a failure.
    if (!customer?.email) return;

    const when = new Date(row.event_date).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const rows: Array<[string, string]> = [
      ['Event date', when],
      ['Quote', pence(row.quoted_price_pence)],
      ['Includes', row.quote_summary || 'Private chef experience'],
    ];
    if (row.assigned_chef) rows.push(['Your chef', row.assigned_chef]);
    const heading = 'Your private chef quote is ready';
    const cta = { label: 'View & accept quote', href: quoteUrl };
    await report(
      'chef.quote',
      sendEmail({
        to: customer.email,
        subject: `Private chef quote: ${pence(row.quoted_price_pence)} — ${BRAND}`,
        html: layout(heading, rows, 'Reply to this email or call us if you would like to discuss it.', cta),
        text: plain(heading, rows, undefined, cta),
      }),
    );
  } catch (err) {
    console.error('[email] chef quote failed', err instanceof Error ? err.message : err);
  }
}

export interface SupportTicketEmail {
  id: string;
  category: string;
  description: string;
  booking_id?: string | null;
  evidence_url?: string | null;
}

/**
 * Notifies the ops inbox of a new support ticket. Silent no-op when
 * SUPPORT_EMAIL_TO is unset, so a developer without it is unaffected.
 * `admin` must be a service-role client (profiles.email column grant).
 */
export async function emailSupportTicket(
  admin: SupabaseClient,
  ticket: SupportTicketEmail,
  raisedById: string,
): Promise<void> {
  const to = process.env.SUPPORT_EMAIL_TO;
  if (!to) return;
  try {
    const { data: raisedBy } = await admin
      .from('profiles')
      .select('email, full_name, role')
      .eq('id', raisedById)
      .maybeSingle<{ email: string | null; full_name: string | null; role: string | null }>();

    const rows: Array<[string, string]> = [
      ['Ticket', ticket.id],
      ['Category', ticket.category],
      ['Raised by', raisedBy?.full_name || raisedBy?.email || 'Unknown user'],
      ['Role', raisedBy?.role ?? 'unknown'],
    ];
    if (ticket.booking_id) rows.push(['Booking', ticket.booking_id]);
    if (ticket.evidence_url) rows.push(['Evidence', ticket.evidence_url]);
    rows.push(['Description', ticket.description]);

    const heading = `Support ticket — ${ticket.category}`;
    await report(
      'support.ticket',
      sendEmail({
        to,
        subject: `[Support] ${ticket.category} — ${ticket.id.slice(0, 8)}`,
        html: layout(heading, rows),
        text: plain(heading, rows),
        // Ops can reply straight to the person who raised it.
        replyTo: raisedBy?.email ?? undefined,
      }),
    );
  } catch (err) {
    console.error('[email] support ticket failed', err instanceof Error ? err.message : err);
  }
}
