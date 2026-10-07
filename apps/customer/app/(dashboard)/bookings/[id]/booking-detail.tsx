'use client';
// Customer-side booking detail + live tracking.
// Subscribes to Supabase Realtime for status / message updates.

import * as React from 'react';
import dynamic from 'next/dynamic';
import {
  Card,
  Button,
  LinkButton,
  statusToStage,
  Field,
  toast,
  BottomSheet,
  Dialog,
  Spinner,
  ChatThreadSkeleton,
} from '@urban-assist/ui';
// K2: framer-motion rides in through this track — split it out of the initial
// bundle (client-only; a Skeleton holds the layout while it loads).
const LiveStatusTrack = dynamic(
  () => import('@urban-assist/ui/live-status-track').then((m) => m.LiveStatusTrack),
  { ssr: false, loading: () => <div aria-hidden="true" className="min-h-64" /> },
);
import { pence, ukDateTime } from '@urban-assist/lib';
import { CANCELLATION_POLICY, londonWallTimeToUtc, utcToLondonWallTime, userFacingError } from '@urban-assist/utils';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { getStripe } from '../../../../lib/stripe-client';
import { stripeElementColors } from '../../../../lib/stripe-appearance';
import {
  isPaymentElementEnabled,
  mountStripePaymentUI,
  type PaymentResult,
  type StripePaymentHandle,
} from '../../../../lib/stripe-payment-ui';
import type { Stripe, StripeCardElement } from '@stripe/stripe-js';
import { Banknote, Phone, MessageSquare, AlertOctagon, CreditCard } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { mergeMessages, shouldShowThreadSkeleton, type DisplayMessage } from '@urban-assist/domain/chat-thread';
import { isContactOpen } from '@urban-assist/domain/job-status';
import { StatusPill } from '../../../../components/status-pill';

/** Stripe/DB payment enum → receipt wording. Unknown values fall back to "Pending". */
const PAYMENT_STATUS_LABEL: Record<string, string> = {
  succeeded: 'Paid',
  requires_payment_method: 'Payment pending',
  requires_action: 'Payment pending',
  requires_confirmation: 'Payment pending',
  requires_capture: 'Authorised',
  processing: 'Processing',
  pending: 'Pending',
  canceled: 'Cancelled',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
  failed: 'Failed',
};

function paymentStatusLabel(status: unknown): string {
  return (typeof status === 'string' && PAYMENT_STATUS_LABEL[status]) || 'Pending';
}

function payErrorMessage(code: unknown): string {
  switch (code) {
    case 'payments_unavailable':
      return 'Card payments are not available right now. Please try again later.';
    case 'booking_cancelled':
      return 'This booking has been cancelled, so there is nothing to pay.';
    default:
      return 'Could not start the payment. Please try again.';
  }
}
import { StickyActionBar, StickyActionMeta } from '../../../../components/sticky-action-bar';
import { PriceSummary } from '@urban-assist/ui';
import { priceBreakdown } from '@urban-assist/domain/pricing';

export function BookingDetail({
  booking: initialBooking,
  payment: initialPayment,
  hasReview = false,
  startCode,
  callNumber = null,
}: {
  booking: any;
  payment: any;
  /** Twilio bridge number (E.164). Null hides every call affordance. */
  callNumber?: string | null;
  hasReview?: boolean;
  startCode: string | null;
}) {
  const router = useRouter();
  const [booking, setBooking] = React.useState(initialBooking);
  const receipt = React.useMemo(
    () =>
      priceBreakdown({
        prePromoPence: (booking.price_pence ?? 0) + (booking.discount_pence ?? 0),
        basePence: booking.base_price_pence ?? null,
        discountPence: booking.discount_pence ?? 0,
        walletPence: booking.wallet_applied_pence ?? 0,
        totalPence: booking.total_pence ?? 0,
      }),
    [
      booking.price_pence,
      booking.discount_pence,
      booking.base_price_pence,
      booking.wallet_applied_pence,
      booking.total_pence,
    ],
  );
  const [payment, setPayment] = React.useState(initialPayment);
  const [messages, setMessages] = React.useState<DisplayMessage[]>([]);
  const [pending, setPending] = React.useState(true);
  const [draft, setDraft] = React.useState('');
  const [reviewed] = React.useState(hasReview);
  const [busy, setBusy] = React.useState(false);
  const [providerLoc, setProviderLoc] = React.useState<{ lat: number; lng: number } | null>(null);
  React.useEffect(() => {
    const sb = supabase();
    const ch = sb
      .channel(`booking-${booking.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'bookings', filter: `id=eq.${booking.id}` },
        (p) => setBooking((b: any) => ({ ...b, ...p.new })),
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `booking_id=eq.${booking.id}`,
        },
        (p) => setMessages((current) => mergeMessages(current, [p.new as DisplayMessage])),
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'payments',
          filter: `booking_id=eq.${booking.id}`,
        },
        (p) => setPayment((cur: any) => ({ ...cur, ...p.new })),
      );

    if (booking.provider_id) {
      ch.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'provider_location',
          filter: `provider_id=eq.${booking.provider_id}`,
        },
        (p) => {
          const loc = p.new as any;
          if (loc && loc.lat && loc.lng) {
            setProviderLoc({ lat: loc.lat, lng: loc.lng });
          }
        },
      );
      // Backfill provider location
      sb.from('provider_location')
        .select('lat, lng')
        .eq('provider_id', booking.provider_id)
        .single()
        .then(({ data }) => {
          if (data) setProviderLoc({ lat: data.lat, lng: data.lng });
        });
    }

    ch.subscribe();
    // Backfill messages.
    sb.from('messages')
      .select('*')
      .eq('booking_id', booking.id)
      .order('created_at')
      .then(({ data }) => {
        setMessages((current) => mergeMessages(current, (data ?? []) as DisplayMessage[]));
      });
    return () => {
      sb.removeChannel(ch);
    };
  }, [booking.id, booking.provider_id]);

  React.useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    async function connectStatusStream() {
      try {
        const response = await fetch('/api/firebase/token', { method: 'POST' });
        if (!response.ok) return;
        const payload = (await response.json()) as { token?: string };
        if (!payload.token || !active) return;
        const { subscribeToBookingStatus } = await import(
          '@urban-assist/integrations/firebase/status-client'
        );
        unsubscribe = await subscribeToBookingStatus({
          bookingId: initialBooking.id,
          customToken: payload.token,
          participant: 'customer_id',
          onEvents(events) {
            const latest = events.at(-1);
            if (latest && active) {
              setBooking((current: Record<string, unknown> | null) => ({
                ...(current ?? {}),
                status: latest.status,
              }));
            }
          },
        });
      } catch (error) {
        console.warn('[urban-assist] Firebase status stream unavailable', error);
      }
    }

    void connectStatusStream();
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [initialBooking.id]);

  React.useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    async function connectChat() {
      try {
        const response = await fetch('/api/firebase/token', { method: 'POST' });
        if (!response.ok) {
          setPending(false);
          return;
        }
        const payload = (await response.json()) as { token?: string };
        if (!payload.token) {
          setPending(false);
          return;
        }
        if (!active) return;
        const { subscribeToBookingChat } = await import(
          '@urban-assist/integrations/firebase/chat-client'
        );
        unsubscribe = await subscribeToBookingChat({
          bookingId: initialBooking.id,
          customToken: payload.token,
          participant: 'customer_id',
          onMessages(incoming) {
            if (!active) return;
            setPending(false);
            setMessages((current) => mergeMessages(current, incoming));
          },
        });
      } catch (error) {
        setPending(false);
        console.warn('[urban-assist] Firebase chat unavailable', error);
      }
    }

    void connectChat();
    return () => {
      active = false;
      setPending(false);
      unsubscribe?.();
    };
  }, [initialBooking.id]);

  const stage = statusToStage(booking.status);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    const body = draft;
    setDraft('');
    // A swallowed failure here silently loses the customer's message — the server
    // legitimately rejects with chat_unavailable until a provider is assigned.
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ booking_id: booking.id, content: body }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(
          j.error === 'chat_unavailable'
            ? 'Chat opens once a professional is assigned to your booking.'
            : 'Your message could not be sent. Please try again.',
        );
      }
    } catch (err: any) {
      setDraft(body);
      toast.error(userFacingError(err, 'Your message could not be sent. Please try again.'));
    }
  }

  const [cashOpen, setCashOpen] = React.useState(false);
  const [cashBusy, setCashBusy] = React.useState(false);

  async function confirmCash() {
    setCashBusy(true);
    try {
      const res = await fetch('/api/cash-confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ booking_id: booking.id }),
      });
      if (!res.ok) throw new Error('cash_confirm_failed');
      setPayment((cur: any) => ({ ...cur, status: 'succeeded' }));
      setCashOpen(false);
      toast.success('Thanks — cash payment confirmed.');
      router.refresh();
    } catch (e: any) {
      toast.error(userFacingError(e, 'Could not confirm the cash payment. Please try again.'));
    } finally {
      setCashBusy(false);
    }
  }

  // Card payment left on `pending` (tab closed / connection lost at "Pay card").
  // The booking survives that, so give it a way to finish paying from here.
  const cardPaymentDue =
    booking.payment_method === 'card' &&
    payment?.status !== 'succeeded' &&
    booking.status !== 'cancelled';
  const [paySecret, setPaySecret] = React.useState<string | null>(null);
  const [payBusy, setPayBusy] = React.useState(false);
  const [payError, setPayError] = React.useState<string | null>(null);
  const [payStripe, setPayStripe] = React.useState<Stripe | null>(null);
  const [payCard, setPayCard] = React.useState<StripeCardElement | null>(null);
  // Payment Element path (NEXT_PUBLIC_PAYMENT_ELEMENT=1): the shared module owns
  // the Elements instance; the legacy card state above stays as the fallback.
  const paymentElementEnabled = isPaymentElementEnabled();
  const [retryHandle, setRetryHandle] = React.useState<StripePaymentHandle | null>(null);
  const [retryReady, setRetryReady] = React.useState(false);
  const [retryComplete, setRetryComplete] = React.useState(false);
  const [retryExpressAvailable, setRetryExpressAvailable] = React.useState(false);

  React.useEffect(() => {
    if (!paySecret) return;
    if (!paymentElementEnabled) {
      let active = true;
      let card: StripeCardElement | null = null;
      const initStripe = async () => {
        const stripe = await getStripe();
        if (!stripe || !active) return;
        card = stripe.elements().create('card', {
          style: {
            base: {
              fontSize: '15px',
              color: stripeElementColors().ink,
              fontFamily: 'Inter, system-ui, sans-serif',
              '::placeholder': { color: stripeElementColors().muted },
            },
          },
        });
        card.mount('#retry-card-element');
        setPayStripe(stripe);
        setPayCard(card);
      };
      void initStripe();
      return () => {
        active = false;
        // Retry can cycle secret → form → secret; a stale card input must not
        // survive under the next mount.
        try {
          card?.unmount();
        } catch {
          /* already gone */
        }
        try {
          document.getElementById('retry-card-element')?.replaceChildren();
        } catch {
          /* already gone */
        }
        setPayCard(null);
      };
    }

    // Payment Element path: wallets + card/other methods via the shared module.
    // The return target is this tracking page — redirect methods come back here
    // and the return-reconcile effect below re-reads server truth.
    let active = true;
    let handle: StripePaymentHandle | null = null;
    setRetryReady(false);
    setRetryComplete(false);
    setRetryExpressAvailable(false);

    const initPaymentElement = async () => {
      handle = await mountStripePaymentUI({
        clientSecret: paySecret,
        paymentElementId: 'retry-payment-element',
        expressElementId: 'retry-express-checkout-element',
        returnUrl: typeof window !== 'undefined' ? window.location.href : '',
        onPaymentReady: () => {
          if (active) setRetryReady(true);
        },
        onPaymentChange: (state) => {
          if (active) setRetryComplete(state.complete);
        },
        onExpressAvailable: (available) => {
          if (active) setRetryExpressAvailable(available);
        },
        onExpressResult: (result) => {
          if (!active) return;
          handleRetryResult(result).catch((e: unknown) => {
            if (active) setPayError(e instanceof Error ? e.message : 'Payment failed');
          });
        },
      });
      if (!active) {
        handle?.destroy();
        return;
      }
      setRetryHandle(handle);
    };
    void initPaymentElement();

    return () => {
      active = false;
      handle?.destroy();
      setRetryHandle(null);
    };
  }, [paySecret]);

  async function startCardPayment() {
    setPayBusy(true);
    setPayError(null);
    try {
      const res = await fetch(`/api/bookings/${booking.id}/pay`, { method: 'POST' });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payErrorMessage(j.error));
      if (j.status === 'succeeded') {
        setPayment((cur: any) => ({ ...cur, status: 'succeeded' }));
        toast.success('This booking is already paid.');
        return;
      }
      if (j.status === 'processing') {
        toast.success('Payment processing — this booking will update when it clears.');
        router.refresh();
        return;
      }
      setPaySecret(j.clientSecret);
    } catch (e: any) {
      setPayError(e.message);
    } finally {
      setPayBusy(false);
    }
  }

  /**
   * Route a Payment Element / Express Checkout retry result. Succeeded → paid;
   * async `processing` (wallets, redirect leftovers) is a visible pending state
   * the webhook + realtime resolve — never an error, and the form is stood down
   * so a second tap cannot double-confirm while the first is in flight.
   */
  async function handleRetryResult(result: PaymentResult) {
    if (result.status === 'succeeded') {
      setPayment((cur: any) => ({ ...cur, status: 'succeeded' }));
      setPaySecret(null);
      toast.success('Payment complete — you’re all set.');
      // The webhook normally persists success; re-hitting /pay makes the server
      // verify the intent and update the row now, so a missed webhook can't
      // leave the receipt on "pending".
      void fetch(`/api/bookings/${booking.id}/pay`, { method: 'POST' }).catch(() => {});
      return;
    }
    if (result.status === 'processing') {
      setPaySecret(null);
      toast.success('Payment processing — this booking will update when it clears.');
      router.refresh();
      return;
    }
    if (result.status === 'requires_action') {
      throw new Error('Additional authentication is required — try again or use another method.');
    }
    throw new Error(result.message);
  }

  // Redirect return: Stripe appends payment_intent / redirect_status to the
  // return_url (this page). Never trust those params — strip them so a refresh
  // or share never replays the return, then reconcile with server truth via
  // /pay, which heals a succeeded intent, reuses a confirmable one, or issues
  // a fresh secret for a genuinely failed attempt.
  React.useEffect(() => {
    let params: URLSearchParams;
    try {
      params = new URL(window.location.href).searchParams;
    } catch {
      return;
    }
    if (!params.has('payment_intent') && !params.has('redirect_status')) return;
    // Strip unconditionally: a paid booking reached via the return_url must not
    // keep a shareable "?redirect_status=succeeded" in the address bar either.
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('payment_intent');
      url.searchParams.delete('payment_intent_client_secret');
      url.searchParams.delete('redirect_status');
      window.history.replaceState(null, '', url);
    } catch {
      /* non-browser render — nothing to strip */
    }
    if (cardPaymentDue) void startCardPayment();
    // Mount-once: the return params are gone after the strip above.
  }, []);

  async function confirmCardPayment() {
    if (paymentElementEnabled && retryHandle && paySecret) {
      setPayBusy(true);
      setPayError(null);
      try {
        await handleRetryResult(await retryHandle.confirm());
      } catch (e: any) {
        setPayError(e.message);
      } finally {
        setPayBusy(false);
      }
      return;
    }
    if (!payStripe || !payCard || !paySecret) return;
    setPayBusy(true);
    setPayError(null);
    try {
      const { paymentIntent, error } = await payStripe.confirmCardPayment(paySecret, {
        payment_method: { card: payCard },
      });
      if (error) throw new Error(error.message ?? 'Payment failed');
      if (paymentIntent?.status !== 'succeeded') {
        throw new Error('Payment was not completed successfully.');
      }
      setPayment((cur: any) => ({ ...cur, status: 'succeeded' }));
      setPaySecret(null);
      setPayCard(null);
      toast.success('Payment complete — you’re all set.');
      // The webhook normally persists success; re-hitting /pay makes the server
      // verify the intent and update the row now, so a missed webhook can't
      // leave the receipt on "pending".
      void fetch(`/api/bookings/${booking.id}/pay`, { method: 'POST' }).catch(() => {});
    } catch (e: any) {
      setPayError(e.message);
    } finally {
      setPayBusy(false);
    }
  }

  async function retryMatching() {
    setBusy(true);
    try {
      const res = await fetch(`/api/bookings/${booking.id}/retry`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Retry failed');
      setBooking((b: any) => ({ ...b, status: 'pending_match' }));
      toast.success('Looking for a professional again.');
      router.refresh();
    } catch (e: any) {
      toast.error(userFacingError(e, 'That payment could not be retried. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState('Schedule changed');

  async function cancel() {
    setBusy(true);
    try {
      const res = await fetch(`/api/bookings/${booking.id}/cancel`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(
          j.error === 'not_cancellable'
            ? 'Too late to cancel: the provider is already on the way. Contact support.'
            : 'Could not cancel',
        );
      }
      setBooking((b: any) => ({ ...b, status: 'cancelled' }));
      toast.success('Booking cancelled.');
      router.refresh();
    } catch (e: any) {
      toast.error(userFacingError(e, 'Your booking could not be cancelled. Please try again.'));
    } finally {
      setBusy(false);
      setCancelOpen(false);
    }
  }

  const cancellable = ['pending_match', 'unmatched', 'assigned'].includes(booking.status);
  const reschedulable = ['pending_match', 'unmatched'].includes(booking.status);
  const [reschedOpen, setReschedOpen] = React.useState(false);
  const [reschedAt, setReschedAt] = React.useState('');

  async function reschedule() {
    setBusy(true);
    try {
      const scheduledAt = londonWallTimeToUtc(reschedAt).toISOString();
      const res = await fetch(`/api/bookings/${booking.id}/reschedule`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ scheduled_at: scheduledAt }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(
          j.error === 'invalid_time' ? 'Pick a time in the future.' : 'Could not reschedule',
        );
      }
      setBooking((b: any) => ({ ...b, scheduled_at: scheduledAt }));
      setReschedOpen(false);
      setReschedAt('');
      toast.success('Booking rescheduled.');
      router.refresh();
    } catch (e: any) {
      toast.error(userFacingError(e, 'Your booking could not be rescheduled. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  const needsRate = booking.status === 'completed' && !reviewed;
  const contactOpen = isContactOpen(booking.status);
  const cashDue =
    booking.payment_method === 'cash' &&
    booking.status === 'completed' &&
    payment?.status !== 'succeeded';

  return (
    <div className="space-y-4 py-2 pb-28 lg:pb-2">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">{booking.category?.name ?? 'Booking'}</h1>
          {booking.items?.length > 1 && (
            <p className="mt-1 text-sm text-ink">
              {booking.items.map((i: any) => i.name).join(' + ')}
            </p>
          )}
          <p className="font-mono-utility text-muted">#{booking.short_code}</p>
        </div>
        <StatusPill status={booking.status} />
      </header>

      {booking.status === 'completed' && !reviewed && (
        <Card className="space-y-3 border-accent/25 bg-accent/5">
          <h2 className="font-display text-lg font-bold text-ink">How was your service?</h2>
          <p className="text-sm text-muted">
            A quick rating helps us improve matching, and helps great professionals get more work.
          </p>
          <LinkButton href={`/bookings/${booking.id}/rate`} className="min-h-12 w-full sm:w-auto">Rate your service</LinkButton>
        </Card>
      )}

      {booking.status === 'unmatched' ? (
        <Card className="space-y-2">
          <div className="flex items-center gap-2 text-danger">
            <AlertOctagon className="h-4 w-4" /> We couldn't find a provider right now.
          </div>
          <p className="text-sm text-muted">
            All eligible professionals were busy or unavailable for that window. Try matching again,
            or pick a different time.
          </p>
          {/* The second button here was a "Notify me when available" control with no
              handler and no backing subscription. Removed rather than left to
              promise an alert that would never arrive. */}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={retryMatching} disabled={busy}>
              {busy ? 'Retrying…' : 'Retry matching'}
            </Button>
          </div>
        </Card>
      ) : booking.status === 'on_the_way' || booking.status === 'in_progress' ? (
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="lg:w-2/3">
            <Card className="p-0 overflow-hidden h-64 lg:h-96 relative skeleton-shimmer">
              {providerLoc ? (
                <img
                  alt="Map of the job address"
                  width={640}
                  height={400}
                  loading="lazy"
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                  src={`https://maps.googleapis.com/maps/api/staticmap?center=${providerLoc.lat},${providerLoc.lng}&zoom=15&size=640x400&scale=2&markers=color:red%7C${providerLoc.lat},${providerLoc.lng}&key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}`}
                />
              ) : (
                <div className="h-full w-full bg-hairline/30 flex items-center justify-center text-muted text-sm">
                  Waiting for location…
                </div>
              )}
            </Card>
          </div>
          <div className="lg:w-1/3">
            <Card className="h-full">
              {/* Desktop version - vertical */}
              <div className="hidden lg:block h-full">
                <LiveStatusTrack stage={stage} orientation="vertical" />
              </div>
              {/* Mobile version - horizontal */}
              <div className="lg:hidden">
                <LiveStatusTrack stage={stage} orientation="horizontal" />
              </div>
            </Card>
          </div>
        </div>
      ) : booking.status === 'cancelled' ? (
        <Card>
          <p className="text-sm text-muted">
            This booking was cancelled.
            {booking.payment_method === 'card' && payment?.status === 'succeeded'
              ? ' Your card payment is being refunded in full.'
              : ''}{' '}
            {booking.provider_service_id ? (
              <Link href={`/book/${booking.provider_service_id}`} className="font-semibold text-accent-deep">
                Book again
              </Link>
            ) : (
              <Link href="/services" className="font-semibold text-accent-deep">
                Find a service
              </Link>
            )}
          </p>
        </Card>
      ) : booking.status === 'disputed' ? (
        <Card>
          <p className="text-sm text-muted">
            This booking is under review. Our support team will be in touch —{' '}
            <Link href={`/help?booking=${booking.id}`} className="font-semibold text-accent-deep">
              add details from Help &amp; support
            </Link>
            .
          </p>
        </Card>
      ) : (
        <Card>
          <LiveStatusTrack stage={stage} />
        </Card>
      )}

      {startCode && ['assigned', 'on_the_way', 'arrived'].includes(booking.status) && (
        <Card className="bg-accent/5 border-accent/20 flex flex-col items-center justify-center py-5">
          <span className="font-mono-utility text-xs text-muted">Start Verification Code</span>
          <span className="font-display text-3xl font-bold tracking-widest mt-1 text-ink">
            {startCode}
          </span>
          <p className="text-caption text-muted mt-2 text-center px-4">
            Provide this 4-digit code to the professional upon arrival to start the service.
          </p>
        </Card>
      )}

      <Card className="space-y-2">
        <div className="text-xs font-mono-utility text-muted">Provider</div>
        {booking.provider ? (
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 overflow-hidden rounded-full bg-hairline">
              {booking.provider.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={booking.provider.avatar_url}
                  width={96} height={96} decoding="async"
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
            <div className="flex-1">
              <div className="font-medium">{booking.provider.full_name}</div>
              <div className="text-xs text-muted">
                ★ {Number(booking.provider.rating_avg ?? 0).toFixed(1)}
              </div>
            </div>
            <div className="flex gap-2">
              {booking.status === 'completed' && booking.provider_service_id && (
                <Button
                  size="sm"
                  onClick={() => router.push(`/book/${booking.provider_service_id}`)}
                >
                  Book again
                </Button>
              )}
              {/* Was a Button with no handler. A call affordance that does nothing
                  is worse than none — render it only when there is a number. */}
              {contactOpen && callNumber && (
                  <a
                    href={`tel:${callNumber}`}
                    className="tap inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-white px-3 py-2 text-xs font-medium text-ink transition hover:bg-bg"
                  >
                    <Phone className="h-4 w-4" aria-hidden /> Call
                  </a>
                )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">No provider matched yet.</p>
        )}
      </Card>

      <Card className="space-y-2">
        <div className="text-xs font-mono-utility text-muted">When & where</div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm">{ukDateTime(booking.scheduled_at)}</p>
          {reschedulable && !reschedOpen && (
            <Button variant="outline" size="sm" onClick={() => setReschedOpen(true)}>
              Reschedule
            </Button>
          )}
        </div>

        <p className="text-sm text-muted">
          {[
            booking.address?.line1,
            booking.address?.line2,
            booking.address?.city,
            booking.address?.postcode,
          ]
            .filter(Boolean)
            .join(', ')}
        </p>
      </Card>

      <Card className="space-y-2">
        <div className="text-xs font-mono-utility text-muted">Receipt</div>
        {/* Was a hand-rolled three-row list: it showed price_pence — already net of
            both the promo and any wallet credit — as "Service", so a discounted
            booking's receipt silently understated the service and never named the
            money taken off. PriceSummary is the one breakdown; reuse it. */}
        <PriceSummary
          itemLabel={
            booking.items?.length > 1
              ? booking.items.map((i: any) => i.name).join(' + ')
              : booking.category?.name ?? 'Service'
          }
          netPence={receipt.netPence}
          discountPence={receipt.discountPence}
          extraLines={receipt.extraLines}
          vatPence={booking.vat_pence}
          totalPence={receipt.totalPence}
        />
        <div className="text-xs text-muted">
          Paid by {booking.payment_method === 'card' ? 'card' : 'cash'} ·{' '}
          <span className={payment?.status === 'succeeded' ? 'text-success-deep' : 'text-accent-deep'}>
            {paymentStatusLabel(payment?.status)}
          </span>
        </div>
        {cashDue && (
          <Button onClick={() => setCashOpen(true)}>
            <Banknote className="mr-2 h-4 w-4" aria-hidden />I paid in cash
          </Button>
        )}
        {cardPaymentDue && !paySecret && (
          <div className="space-y-2 border-t border-hairline pt-3">
            <p className="text-xs text-muted">
              Your card payment didn&apos;t go through — finish paying to secure this booking.
            </p>
            <Button
              onClick={startCardPayment}
              onPointerDown={() => {
                // Warm up Stripe.js during the secret fetch — the v3 download
                // overlaps the round-trip instead of serialising after it.
                void getStripe();
              }}
              disabled={payBusy}
            >
              <CreditCard className="mr-2 h-4 w-4" aria-hidden />
              {payBusy ? 'Preparing…' : 'Complete payment'}
            </Button>
            {payError && <p className="text-xs text-danger">{payError}</p>}
          </div>
        )}
        {cardPaymentDue && paySecret && (
          paymentElementEnabled ? (
            <div className="space-y-3 border-t border-hairline pt-3">
              <div className="text-xs font-mono-utility text-muted">Secure payment</div>
              <div
                id="retry-express-checkout-element"
                aria-hidden={retryExpressAvailable ? undefined : true}
                className={retryExpressAvailable ? '' : 'hidden'}
              />
              {!retryReady && (
                <div aria-busy="true" className="rounded-xl border border-input-border bg-white px-3 py-3 text-xs text-muted">
                  Loading secure payment form…
                </div>
              )}
              <div
                id="retry-payment-element"
                aria-hidden={!retryReady || undefined}
                className={`rounded-xl border border-input-border bg-white px-3 py-3 ${retryReady ? '' : 'hidden'}`}
              />
              <Button onClick={confirmCardPayment} disabled={payBusy || !retryComplete} className="w-full">
                {payBusy ? 'Processing payment…' : `Pay ${pence(booking.total_pence - (booking.wallet_applied_pence ?? 0))}`}
              </Button>
              {payError && <p className="text-xs text-danger">{payError}</p>}
            </div>
          ) : (
          <div className="space-y-3 border-t border-hairline pt-3">
            <div className="text-xs font-mono-utility text-muted">Secure card input</div>
            <div id="retry-card-element" className="rounded-xl border border-input-border bg-white px-3 py-3" />
            <Button onClick={confirmCardPayment} disabled={payBusy || !payCard} className="w-full">
              {payBusy ? 'Processing payment…' : `Pay ${pence(booking.total_pence - (booking.wallet_applied_pence ?? 0))}`}
            </Button>
            {payError && <p className="text-xs text-danger">{payError}</p>}
          </div>
          )
        )}
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-mono-utility text-muted">
            Chat with {booking.provider?.full_name ?? 'your provider'}
          </h2>
          {contactOpen && callNumber && (
            <a
              href={`tel:${callNumber}`}
              className="tap flex items-center gap-1 text-xs font-medium text-accent-deep"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden /> Call
            </a>
          )}
        </div>
        {shouldShowThreadSkeleton(pending, messages) ? (
          <ChatThreadSkeleton messages={5} />
        ) : (
          <ul aria-live="polite" className="max-h-64 space-y-1.5 overflow-y-auto text-sm">
            {messages.length === 0 && (
              <li className="text-muted">
                {contactOpen
                  ? 'No messages yet — say hi.'
                  : booking.status === 'completed' || booking.status === 'cancelled'
                    ? 'No messages were exchanged.'
                    : 'No messages yet — say hi when you\'re matched.'}
              </li>
            )}
            {messages.map((m, i) => {
              const label = dayLabel(m.created_at);
              const showDivider = i === 0 || dayLabel(messages[i - 1].created_at) !== label;
              const mine = m.sender_id === booking.customer_id;
              return (
                <React.Fragment key={m.id}>
                  {showDivider && (
                    <li className="py-1.5 text-center text-caption text-muted">{label}</li>
                  )}
                  <li
                    className={`flex max-w-[80%] flex-col rounded-xl px-3 py-2 ${
                      mine ? 'ml-auto bg-accent text-on-accent' : 'mr-auto bg-bg text-ink'
                    }`}
                  >
                    <span>{m.content}</span>
                    <span
                      className={`mt-0.5 self-end text-caption ${mine ? 'text-on-accent/80' : 'text-muted'}`}
                    >
                      {hhmm(m.created_at)}
                    </span>
                  </li>
                </React.Fragment>
              );
            })}
          </ul>
        )}
        {contactOpen ? (
          <form onSubmit={sendMessage} className="flex gap-2">
            <input
              className="tap flex-1 rounded-xl border border-hairline bg-white px-3 py-2 text-base"
              aria-label="Message your provider" placeholder="Message your provider"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <Button type="submit" aria-label="Send message" disabled={!draft.trim()}>
              <MessageSquare className="h-4 w-4" />
            </Button>
          </form>
        ) : (
          // Contact closes with the job (same rule the message API enforces). After
          // that the customer talks to us, not the professional.
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bg px-3 py-2.5 text-xs text-muted">
            <span>
              {booking.status === 'completed' || booking.status === 'cancelled'
                ? 'Chat and calls close once a booking ends.'
                : 'Chat opens once a professional is assigned.'}
            </span>
            {(booking.status === 'completed' || booking.status === 'cancelled') && (
              <Link
                href={`/help?booking=${booking.id}`}
                className="tap font-semibold text-accent-deep"
              >
                Need help with this booking?
              </Link>
            )}
          </div>
        )}
      </Card>

      {needsRate && !cashDue && (
        <StickyActionBar bottomClassName="above-tabbar">
          <StickyActionMeta label="Feedback" value="Rate your service" />
          <LinkButton href={`/bookings/${booking.id}/rate`} className="min-h-12 px-5">Rate</LinkButton>
        </StickyActionBar>
      )}

      {cashDue && (
        <StickyActionBar bottomClassName="above-tabbar">
          <StickyActionMeta label="Payment" value="Cash due" />
          <Button className="min-h-12 px-5" onClick={() => setCashOpen(true)}>
            <Banknote className="mr-2 h-4 w-4" aria-hidden /> Confirm cash
          </Button>
        </StickyActionBar>
      )}

      {cancellable && (
        <Button
          variant="outline"
          className="w-full text-danger border-danger/40 hover:border-danger"
          onClick={() => setCancelOpen(true)}
          disabled={busy}
        >
          {busy ? 'Cancelling…' : 'Cancel booking'}
        </Button>
      )}

      {/* Reschedule: native <dialog> via the Dialog primitive — Esc, focus trap
          and return-focus come with it. */}
      <Dialog
        open={reschedOpen}
        onClose={() => setReschedOpen(false)}
        title="Reschedule booking"
        description="Pick a new date and time. We will look for a professional for the new slot."
        footer={
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setReschedOpen(false)}>
              Keep current time
            </Button>
            <Button className="flex-1" onClick={reschedule} disabled={busy || !reschedAt}>
              {busy && <Spinner />}
              {busy ? 'Rescheduling…' : 'Confirm new time'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="New date and time" htmlFor="reschedule-at">
            <input
              id="reschedule-at"
              type="datetime-local"
              className="w-full tap rounded-xl border border-hairline bg-white px-3.5 py-2.5 text-base focus:border-ink focus:outline-none"
              min={utcToLondonWallTime(new Date(Date.now() + 60 * 60 * 1000))}
              value={reschedAt}
              onChange={(e) => setReschedAt(e.target.value)}
            />
          </Field>
          <p className="rounded-xl border border-hairline bg-bg p-3 text-xs leading-relaxed text-charcoal">
            <strong className="text-ink">Cancellation policy:</strong> {CANCELLATION_POLICY}
          </p>
        </div>
      </Dialog>

      <BottomSheet
        open={cashOpen}
        onClose={() => setCashOpen(false)}
        title={`Confirm you paid ${pence(booking.total_pence - (booking.wallet_applied_pence ?? 0))} in cash?`}
        description="Only confirm once you have handed the cash to your professional."
        footer={
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setCashOpen(false)}>
              Not yet
            </Button>
            <Button className="flex-1" onClick={confirmCash} disabled={cashBusy}>
              {cashBusy && <Spinner />}
              {cashBusy ? 'Confirming…' : 'Yes, I paid'}
            </Button>
          </div>
        }
      >
        {null}
      </BottomSheet>

      <BottomSheet
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this booking?"
        footer={
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setCancelOpen(false)}>
              Keep booking
            </Button>
            <Button variant="danger" className="flex-1" onClick={cancel} disabled={busy}>
              {busy && <Spinner />}
              {busy ? 'Cancelling…' : 'Cancel booking'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="rounded-xl border border-hairline bg-bg p-3 text-xs leading-relaxed text-charcoal">
            <strong className="text-ink">Cancellation policy:</strong> {CANCELLATION_POLICY}
          </p>

          <fieldset className="space-y-2">
            <legend className="mb-2 block text-xs font-bold text-ink">
              Please select a reason
            </legend>
            {['Schedule changed', 'Booked by mistake', 'Found another provider'].map((reason) => (
              <label
                key={reason}
                className="tap flex cursor-pointer items-center gap-3 rounded-xl border border-hairline px-3 py-2 hover:bg-bg"
              >
                <input
                  type="radio"
                  name="cancel_reason"
                  checked={cancelReason === reason}
                  onChange={() => setCancelReason(reason)}
                  className="accent-danger"
                />
                <span className="text-sm font-medium text-ink">{reason}</span>
              </label>
            ))}
          </fieldset>
        </div>
      </BottomSheet>
    </div>
  );
}

function hhmm(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
