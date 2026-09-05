import * as React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect, notFound } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { Card, LinkButton, SuccessCheck } from '@urban-assist/ui';
import { pence } from '@urban-assist/lib';
import { CANCELLATION_POLICY } from '@urban-assist/utils';
import { Calendar, MapPin, CreditCard, Receipt, AlertTriangle, CalendarPlus, MessageSquare } from 'lucide-react';
import { StatusPill } from '../../../../components/status-pill';
import { StickyActionBar } from '../../../../components/sticky-action-bar';
import { formatSlotSummary } from '../../../../lib/booking-slots';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Booking received',
  robots: { index: false, follow: false },
};

export default async function BookingSuccessPage(props: { searchParams: Promise<{ id?: string }> }) {
  const searchParams = await props.searchParams;
  if (!searchParams.id) {
    redirect('/');
  }

  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) {
    redirect('/login');
  }

  const { data: booking } = await db
    .from('bookings')
    .select(
      'id, short_code, status, scheduled_at, total_pence, payment_method, category:service_categories(name), address:addresses(line1, city, postcode)',
    )
    .eq('id', searchParams.id)
    .eq('customer_id', user.id)
    .single();

  if (!booking) {
    notFound();
  }

  // The page is refresh-safe and reachable by URL, so "Payment received" must
  // come from the payment row, not from the customer having *chosen* card. A
  // customer who abandoned the Stripe step used to read that they had paid.
  const { data: payment } = await db
    .from('payments')
    .select('status')
    .eq('booking_id', booking.id)
    .maybeSingle();

  const isCard = booking.payment_method === 'card';
  const cardPaid = isCard && payment?.status === 'succeeded';
  const cardUnpaid = isCard && !cardPaid;

  const heading = cardUnpaid ? 'Booking saved — payment not completed' : 'Booking received';
  const subheading = cardUnpaid
    ? 'Your slot is held but the card payment did not go through. Pay now to secure it.'
    : cardPaid
      ? 'Payment received. We are matching a verified professional for your slot — track status below.'
      : 'We are matching a verified professional. Pay with cash after the job and confirm in the app.';
  const payLabel = cardPaid
    ? 'Paid by card'
    : cardUnpaid
      ? 'Payment not completed'
      : 'Pay with cash after service';

  const category = Array.isArray(booking.category) ? booking.category[0] : booking.category;
  const address = Array.isArray(booking.address) ? booking.address[0] : booking.address;

  // D3 "what next": a calendar file for the 2-hour slot window (Europe/London),
  // a message link once a professional is matched, and the policy restated.
  const addressLine = [address?.line1, address?.city, address?.postcode].filter(Boolean).join(', ');
  const escIcs = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const londonBasic = (iso: string, plusHours = 0) => {
    const d = new Date(new Date(iso).getTime() + plusHours * 3600_000);
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).formatToParts(d);
    const p: Record<string, string> = {};
    for (const x of parts) p[x.type] = x.value;
    const hour = p.hour === '24' ? '00' : p.hour;
    return `${p.year}${p.month}${p.day}T${hour}${p.minute}${p.second}`;
  };
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Urban Assist//Booking//EN',
    'BEGIN:VEVENT',
    `UID:${booking.id}@urbanassist.co.uk`,
    `DTSTAMP:${londonBasic(new Date().toISOString())}`,
    `DTSTART;TZID=Europe/London:${londonBasic(booking.scheduled_at)}`,
    `DTEND;TZID=Europe/London:${londonBasic(booking.scheduled_at, 2)}`,
    `SUMMARY:${escIcs(category?.name ?? 'Home Service')} — Urban Assist`,
    `LOCATION:${escIcs(addressLine)}`,
    `DESCRIPTION:${escIcs(`Booking #${booking.short_code}. ${CANCELLATION_POLICY}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const icsHref = `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
  // A chat only exists once the matching engine assigns a professional — no
  // invented ETA before that (Honest-V1).
  const matched = ['assigned', 'on_the_way', 'arrived', 'in_progress', 'completed'].includes(booking.status);

  return (
    <div className="space-y-6 py-6 pb-24 lg:pb-6 max-w-xl mx-auto text-center">
      <div className="flex justify-center">
        {cardUnpaid ? (
          <span className="grid h-20 w-20 place-items-center rounded-full bg-amber/15 text-amber-deep">
            <AlertTriangle className="h-9 w-9" aria-hidden="true" />
          </span>
        ) : (
          <SuccessCheck size={80} />
        )}
      </div>

      <div className="space-y-2">
        <h1 className="font-display text-2xl font-bold text-ink">{heading}</h1>
        <p className="text-sm text-muted">{subheading}</p>
      </div>

      <Card className="animate-pop-in border border-hairline bg-white p-5 rounded-xl shadow-card text-left space-y-4">
        <div className="flex items-center justify-between border-b border-hairline pb-3">
          <span className="font-mono-utility text-xs text-muted uppercase tracking-wider">
            Booking #{booking.short_code}
          </span>
          <StatusPill status={booking.status} />
        </div>

        <ul className="space-y-3.5 text-sm">
          <li className="flex items-start gap-3">
            <Receipt className="h-4.5 w-4.5 text-muted mt-0.5" aria-hidden="true" />
            <div>
              <span className="text-muted block text-xs">Service</span>
              <span className="font-bold text-ink">{category?.name ?? 'Home Service'}</span>
            </div>
          </li>
          <li className="flex items-start gap-3">
            <Calendar className="h-4.5 w-4.5 text-muted mt-0.5" aria-hidden="true" />
            <div>
              <span className="text-muted block text-xs">Time window</span>
              {/* The 2-hour window the customer picked, not a point-in-time
                  "10:00" that reads like a fixed appointment. */}
              <span className="font-bold text-ink">{formatSlotSummary(booking.scheduled_at)}</span>
            </div>
          </li>
          <li className="flex items-start gap-3">
            <MapPin className="h-4.5 w-4.5 text-muted mt-0.5" aria-hidden="true" />
            <div>
              <span className="text-muted block text-xs">Address</span>
              <span className="font-bold text-ink">
                {[address?.line1, address?.city, address?.postcode].filter(Boolean).join(', ')}
              </span>
            </div>
          </li>
          <li className="flex items-start gap-3">
            <Receipt className="h-4.5 w-4.5 text-muted mt-0.5" aria-hidden="true" />
            <div>
              <span className="text-muted block text-xs">Total</span>
              <span className="font-bold text-ink font-mono-utility">{pence(booking.total_pence)}</span>
            </div>
          </li>
          <li className="flex items-start gap-3">
            <CreditCard className="h-4.5 w-4.5 text-muted mt-0.5" aria-hidden="true" />
            <div>
              <span className="text-muted block text-xs">Payment</span>
              <span className={`font-bold ${cardUnpaid ? 'text-amber-deep' : 'text-ink'}`}>{payLabel}</span>
              {cardUnpaid && (
                <Link
                  href={`/bookings/${booking.id}`}
                  className="mt-1 block text-xs font-semibold text-accent-deep underline underline-offset-2"
                >
                  Pay now to secure your slot
                </Link>
              )}
            </div>
          </li>
        </ul>
      </Card>

      <Card className="border border-hairline bg-white p-5 rounded-xl shadow-card text-left space-y-4">
        <h2 className="font-display text-lg font-bold text-ink">What happens next</h2>
        <ul className="space-y-3.5 text-sm">
          <li className="flex items-start gap-3">
            <CalendarPlus className="h-4.5 w-4.5 text-muted mt-0.5" aria-hidden="true" />
            <div>
              <span className="text-muted block text-xs">Your slot</span>
              <a
                href={icsHref}
                download={`urban-assist-booking-${booking.short_code}.ics`}
                className="font-bold text-accent-deep underline underline-offset-2"
              >
                Add to calendar
              </a>
            </div>
          </li>
          <li className="flex items-start gap-3">
            <MessageSquare className="h-4.5 w-4.5 text-muted mt-0.5" aria-hidden="true" />
            <div>
              <span className="text-muted block text-xs">Your professional</span>
              {matched ? (
                <Link
                  href="/messages"
                  className="font-bold text-accent-deep underline underline-offset-2"
                >
                  Message your professional
                </Link>
              ) : (
                <span className="font-bold text-ink">
                  We&apos;ll notify you the moment a professional is matched
                </span>
              )}
            </div>
          </li>
        </ul>
        <p className="border-t border-hairline pt-3 text-xs leading-relaxed text-muted">{CANCELLATION_POLICY}</p>
      </Card>

      <div className="hidden lg:flex gap-3 justify-center pt-2">
        <LinkButton href={`/bookings/${booking.id}`} className="px-8">{cardUnpaid ? 'Pay now' : 'Track booking'}</LinkButton>
        <LinkButton href="/" variant="outline" className="px-8">
          Back to home
        </LinkButton>
      </div>

      <StickyActionBar>
        <LinkButton href={`/bookings/${booking.id}`} size="block" className="block w-full min-h-12">
          {cardUnpaid ? 'Pay now' : 'Track booking'}
        </LinkButton>
      </StickyActionBar>
    </div>
  );
}
