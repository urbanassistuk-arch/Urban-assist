'use client';
// Wireframe S4: live status timeline (annotation 8) + gold quote card that
// appears ONLY once the admin sets quoted_price (annotation 9). Realtime
// subscription follows the house pattern from bookings/[id]/booking-detail.tsx
// (channel + postgres_changes + backfill + removeChannel).
import * as React from 'react';
import { CalendarDays, ChevronDown, MapPin, MessageCircle, PhoneCall, Users } from 'lucide-react';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { pence, ukDate } from '@urban-assist/lib';
import { Button, Card, toast } from '@urban-assist/ui';
import { userFacingError } from '@urban-assist/utils';
import {
  BOOKING_MANAGER_PHONE,
  BOOKING_MANAGER_WHATSAPP,
  CHEF_CUSTOMER_COLUMNS,
  TIME_SLOTS,
  VENUES,
} from '@/lib/chef';

interface ChefBooking {
  id: string;
  status: string;
  event_date: string;
  time_slot: string;
  guest_count: number;
  cuisine: string[];
  dishes_count: number;
  venue_type: string;
  address: string;
  notes: string | null;
  quoted_price_pence: number | null;
  quote_summary: string | null;
  assigned_chef: string | null;
  created_at: string;
}

const STEPS = [
  { key: 'requested', title: 'Request received', hint: 'We got your event details' },
  { key: 'quoted', title: 'Quote sent — waiting for you', hint: 'We called & finalised your menu' },
  { key: 'confirmed', title: 'Confirmed', hint: 'Accept the quote to confirm' },
  { key: 'completed', title: 'Completed', hint: 'Rate your chef' },
];

function slotLabel(v: string) {
  return TIME_SLOTS.find((s) => s.value === v)?.label ?? v;
}
function venueLabel(v: string) {
  return VENUES.find((s) => s.value === v)?.label ?? v;
}

interface ChefReview {
  rating: number;
  comment: string | null;
}

function ChefRating({ bookingId, initial }: { bookingId: string; initial: ChefReview | null }) {
  const [review, setReview] = React.useState(initial);
  const [rating, setRating] = React.useState(0);
  const [comment, setComment] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (review) {
    return (
      <div className="mt-5 rounded-xl border border-hairline bg-white p-4 shadow-card">
        <p className="text-body-sm font-bold text-ink">Thanks — you rated your chef</p>
        <p className="mt-1 text-title-sm text-accent-deep" aria-label={`${review.rating} out of 5 stars`}>
          {'★'.repeat(review.rating)}
          <span className="text-hairline">{'★'.repeat(5 - review.rating)}</span>
        </p>
        {review.comment && <p className="mt-1 text-meta text-muted">&ldquo;{review.comment}&rdquo;</p>}
      </div>
    );
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/chef-bookings/${bookingId}/review`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rating, comment: comment.trim() || null }),
      });
      if (res.status === 409) {
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        if (error === 'already_reviewed') {
          setReview({ rating, comment: comment.trim() || null });
          return;
        }
      }
      if (!res.ok) throw new Error('Could not save your rating — please try again.');
      setReview({ rating, comment: comment.trim() || null });
      toast('Thanks for rating your chef!', 'success');
    } catch (err) {
      setError(userFacingError(err, 'Could not save your rating — please try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="rate" className="mt-5 scroll-mt-20 rounded-xl border border-hairline bg-white p-4 shadow-card">
      <p className="text-body-sm font-bold text-ink">How was your chef?</p>
      <div role="radiogroup" aria-label="Rate your chef" className="mt-2 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n === 1 ? '' : 's'}`}
            onClick={() => setRating(n)}
            className={`tap grid h-11 w-11 place-items-center rounded-lg text-2xl transition ${
              n <= rating ? 'text-accent-deep' : 'text-hairline hover:text-muted'
            }`}
          >
            ★
          </button>
        ))}
      </div>
      <textarea
        rows={2}
        maxLength={2000}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        aria-label="Tell us more (optional)"
        placeholder="Tell us more (optional)"
        className="mt-2 w-full resize-none rounded-xl border border-hairline bg-white p-3 text-sm text-ink focus:border-accent focus:outline-none"
      />
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
      <Button onClick={submit} disabled={rating === 0 || busy} className="mt-2 w-full">
        {busy ? 'Saving…' : 'Submit rating'}
      </Button>
    </div>
  );
}

export function ChefBookingClient({
  initial,
  initialReview = null,
}: {
  initial: ChefBooking;
  initialReview?: ChefReview | null;
}) {
  const [booking, setBooking] = React.useState(initial);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [discussOpen, setDiscussOpen] = React.useState(false);
  const [discussMsg, setDiscussMsg] = React.useState('');
  // ponytail: per page load only; persist via a revision_requested_at column if it must survive reloads.
  const [revisionRequested, setRevisionRequested] = React.useState(false);
  const bookingRef = React.useRef(booking);
  bookingRef.current = booking;
  const revisionRef = React.useRef(false);
  revisionRef.current = revisionRequested;
  const onRequoteRef = React.useRef(() => {});
  onRequoteRef.current = () => {
    if (!revisionRef.current) return;
    setRevisionRequested(false);
    toast('Your revised quote is ready — take a look below.', 'success');
  };

  // Live quote: subscribe first, then backfill — realtime only delivers deltas.
  React.useEffect(() => {
    const sb = supabase();
    const ch = sb
      .channel(`chef-booking-${initial.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'chef_bookings', filter: `id=eq.${initial.id}` },
        (payload) => {
          const next = payload.new as Partial<ChefBooking>;
          const cur = bookingRef.current;
          // A changed price/summary on a quoted booking = the desk re-quoted.
          // Only compare keys the payload actually carries.
          const changed = (k: 'quoted_price_pence' | 'quote_summary') => k in next && next[k] !== cur[k];
          if (next.status === 'quoted' && (changed('quoted_price_pence') || changed('quote_summary'))) {
            onRequoteRef.current();
          }
          setBooking((c) => ({ ...c, ...next }));
        },
      )
      .subscribe();
    sb.from('chef_bookings')
      .select(CHEF_CUSTOMER_COLUMNS)
      .eq('id', initial.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setBooking(data as unknown as ChefBooking);
      });
    return () => {
      sb.removeChannel(ch);
    };
  }, [initial.id]);

  async function respond(action: 'accept' | 'discuss' | 'cancel', message?: string) {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/chef-bookings/${booking.id}/respond`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // Send the price on screen so an accept can never confirm a requote
        // the customer has not seen (the route conditions the write on it).
        body: JSON.stringify({
          action,
          message,
          ...(action === 'accept' && booking.quoted_price_pence != null
            ? { quoted_price_pence: booking.quoted_price_pence }
            : {}),
        }),
      });
      if (res.status === 409) {
        // quote_changed: a requote landed after this page rendered. Anything
        // else (not_quoted, not_cancellable): the booking moved on entirely.
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          error === 'quote_changed'
            ? 'This quote has just changed — check the new price and try again.'
            : 'This booking has just been updated — refresh to see its current status.',
        );
      }
      if (!res.ok) throw new Error('Could not update — please try again or call us.');
      const { status } = await res.json();
      setBooking((cur) => ({ ...cur, status }));
      if (action === 'discuss') {
        setDiscussOpen(false);
        setDiscussMsg('');
        setRevisionRequested(true);
        toast(
          'Your request for a revised quotation has been submitted — our booking manager will call you back shortly.',
          'success',
        );
      }
    } catch (err) {
      setError(userFacingError(err, 'That could not be saved. Please try again.'));
    } finally {
      setBusy(null);
    }
  }

  const stepIndex = STEPS.findIndex((s) => s.key === booking.status);
  const cancelled = booking.status === 'cancelled';
  const showQuote = booking.quoted_price_pence != null && ['quoted', 'confirmed', 'completed'].includes(booking.status);

  return (
    <div className="mx-auto max-w-lg px-4 py-6 sm:px-6">
      <h1 className="text-title-sm font-extrabold leading-tight tracking-tight text-ink">
        Chef Booking #{booking.id.slice(0, 8).toUpperCase()}
      </h1>

      {/* Event summary */}
      <Card className="mt-4 space-y-1.5 rounded-xl border border-hairline bg-white p-4 text-body-sm text-ink shadow-card">
        <p className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-muted" aria-hidden="true" />
          {ukDate(booking.event_date)} · {slotLabel(booking.time_slot)}
        </p>
        <p className="flex items-center gap-2">
          <Users className="h-4 w-4 text-muted" aria-hidden="true" />
          {booking.guest_count} guests · {booking.cuisine.join(', ') || 'Cuisine on call'} · {booking.dishes_count} dishes
        </p>
        <p className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-muted" aria-hidden="true" />
          {venueLabel(booking.venue_type)} — {booking.address}
        </p>
        {booking.assigned_chef && (
          <p className="pt-1 text-meta font-semibold text-accent-deep">
            Assigned chef: {booking.assigned_chef}
          </p>
        )}
      </Card>

      {/* Timeline (chef flow has its own 4 steps — not the 6-stage booking track) */}
      {cancelled ? (
        <p className="mt-5 rounded-xl border border-hairline bg-white px-4 py-3 text-sm font-medium text-muted shadow-card">
          This request was cancelled. Fancy another date?{' '}
          <a href="/services/chef-on-demand/book" className="font-bold text-accent-deep underline">
            Start a new request
          </a>
        </p>
      ) : (
        <ol className="mt-5 space-y-4" aria-label="Booking progress">
          {STEPS.map((step, i) => {
            const done = i < stepIndex;
            const now = i === stepIndex;
            return (
              <li key={step.key} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 transition-colors duration-500 ${
                    done
                      ? 'border-success-deep bg-success-deep'
                      : now
                        ? 'dot-pulse border-accent bg-accent'
                        : 'border-hairline bg-white'
                  }`}
                />
                <div>
                  <p className={`text-body-sm font-bold ${now ? 'text-ink' : done ? 'text-ink/80' : 'text-muted'}`}>
                    {step.title}
                  </p>
                  <p className="text-caption text-muted">{step.hint}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {/* Ink quote card — the ONLY place a price ever appears for this service.
          Dark panel makes the quote the visual event; ember carries the price
          and the accept action. */}
      {showQuote && (
        <div className="mt-5 overflow-hidden rounded-xl bg-ink p-4">
          <p className="text-caption font-extrabold uppercase tracking-wider text-bg/60">
            Your quoted price (fixed on call)
          </p>
          <p className="mt-1 font-mono-utility text-title font-extrabold text-bg">
            {pence(booking.quoted_price_pence!)}
          </p>
          {booking.quote_summary && (
            <p className="mt-1 text-meta text-bg/80">{booking.quote_summary}</p>
          )}

          {booking.status === 'quoted' && (
            <>
              <div className="mt-3 flex gap-2">
                <Button
                  onClick={() => respond('accept')}
                  disabled={busy !== null}
                  className="flex-1"
                >
                  {busy === 'accept' ? 'Confirming…' : 'Accept & Confirm'}
                </Button>
                <Button
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() => setDiscussOpen((v) => !v)}
                    className="flex-1 border-white/30 bg-transparent text-bg hover:bg-white/10"
                >
                  Discuss Again
                </Button>
              </div>
              {discussOpen && (
                <div className="mt-3 space-y-2">
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={discussMsg}
                    onChange={(e) => setDiscussMsg(e.target.value)}
                    placeholder="What would you like to change? We'll call you back."
                    className="w-full resize-none rounded-xl border border-hairline bg-white p-3 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                  <Button
                    size="sm"
                    onClick={() => respond('discuss', discussMsg)}
                    disabled={busy !== null}
                    className="w-full"
                  >
                    {busy === 'discuss' ? 'Sending…' : 'Send & request another call'}
                  </Button>
                </div>
              )}
              {revisionRequested && !discussOpen && (
                <p role="status" className="mt-3 rounded-lg bg-white/10 px-3 py-2 text-meta font-semibold text-bg">
                  ✓ Revision requested — we&rsquo;ll call you to rework your quote. The new price will appear here.
                </p>
              )}
            </>
          )}
          {booking.status === 'confirmed' && (
            <p className="mt-2 text-meta font-bold text-success">
              Confirmed — your chef is booked. See you at the party!
            </p>
          )}
        </div>
      )}

      {/* Live agent card (spec §4A/§4B, honest variant): a real human really is
          on the request — the booking manager line — but we never invent a
          named person. WhatsApp escalation renders only once a number exists. */}
      {!showQuote && !cancelled && booking.status === 'requested' && (
        <div className="mt-5 rounded-xl border border-hairline bg-white p-4 shadow-card">
          <div className="flex items-start gap-3">
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-bg"
              aria-hidden="true"
            >
              <PhoneCall className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="text-body-sm font-bold text-ink">
                A booking manager has your request
              </p>
              <p className="mt-0.5 text-meta leading-relaxed text-muted">
                We&rsquo;ll call you within 30 min to fix your menu &amp; exact price —
                your quote then appears right here, live.
              </p>
            </div>
          </div>
          {BOOKING_MANAGER_WHATSAPP && (
            <a
              href={`https://wa.me/${BOOKING_MANAGER_WHATSAPP}`}
              target="_blank"
              rel="noopener noreferrer"
              className="tap mt-3 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white px-4 py-2.5 text-body-sm font-bold text-ink transition active:scale-[0.99]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              No call yet? Message us on WhatsApp
            </a>
          )}
        </div>
      )}

      {/* What happens next (spec §4C) — only steps the service actually does. */}
      {!cancelled && booking.status !== 'completed' && (
        <details className="group mt-5 rounded-xl border border-hairline bg-white shadow-card">
          <summary className="tap flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-body-sm font-bold text-ink [&::-webkit-details-marker]:hidden">
            What happens after I accept the quote?
            <ChevronDown
              className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <ol className="space-y-2.5 border-t border-hairline px-4 py-3.5">
            {[
              'We call you and fix the menu & exact price together',
              'You accept the quote here — that confirms your chef',
              'Your chef arrives, cooks fresh in your kitchen, serves and cleans up',
              'You rate the experience so we keep quality high',
            ].map((step, i) => (
              <li key={step} className="flex items-start gap-2.5 text-meta leading-relaxed text-muted">
                <span
                  className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-hairline bg-bg text-caption font-extrabold text-muted"
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </details>
      )}

      {booking.status === 'completed' && <ChefRating bookingId={booking.id} initial={initialReview} />}

      {error && <p className="mt-3 text-xs text-danger">{error}</p>}

      <a
        href={`tel:${BOOKING_MANAGER_PHONE}`}
        className="tap mt-5 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white px-4 py-2.5 text-body-sm font-bold text-ink transition active:scale-[0.99]"
      >
        <PhoneCall className="h-4 w-4" aria-hidden="true" />
        Call booking manager
      </a>

      {['requested', 'quoted'].includes(booking.status) && (
        <button
          type="button"
          onClick={() => respond('cancel')}
          disabled={busy !== null}
          className="tap mx-auto mt-4 block text-meta font-medium text-muted underline"
        >
          {busy === 'cancel' ? 'Cancelling…' : 'Cancel this request'}
        </button>
      )}
    </div>
  );
}
