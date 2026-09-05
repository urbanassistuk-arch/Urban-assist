import * as React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect, notFound } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { Card, Button, SuccessCheck } from '@urban-assist/ui';
import { pence } from '@urban-assist/lib';
import { Calendar, MapPin, CreditCard, Receipt, AlertTriangle } from 'lucide-react';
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
                  Pay now
                </Link>
              )}
            </div>
          </li>
        </ul>
      </Card>

      <div className="hidden lg:flex gap-3 justify-center pt-2">
        <Link href={`/bookings/${booking.id}`}>
          <Button className="px-8">{cardUnpaid ? 'Pay now' : 'Track booking'}</Button>
        </Link>
        <Link href="/">
          <Button variant="outline" className="px-8">
            Back to home
          </Button>
        </Link>
      </div>

      <StickyActionBar>
        <Link href={`/bookings/${booking.id}`} className="block w-full">
          <Button size="block" className="min-h-12">
            {cardUnpaid ? 'Pay now' : 'Track booking'}
          </Button>
        </Link>
      </StickyActionBar>
    </div>
  );
}
