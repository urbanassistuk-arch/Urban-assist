'use client';
import * as React from 'react';
import { Button, Card, Field, Textarea } from '@urban-assist/ui';
import { useSearchParams } from 'next/navigation';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { ukDate } from '@urban-assist/lib';
import { userFacingError } from '@urban-assist/utils';
import { CrisisCard } from '@/components/crisis-card';

const CATEGORIES = ['Booking issue', 'Payment or refund', 'Service quality', 'Account', 'Other'];

// ponytail: no "Attach evidence" control. There is no Storage upload behind it
// yet, and the old stub wrote a placeholder URL into the ticket. Add the control
// back with the upload, not before.
export function SupportForm({ onSubmitted }: { onSubmitted?: () => void } = {}) {
  // Booking pages deep-link here once chat closes: /help?booking=<id>.
  const preselectedBooking = useSearchParams().get('booking') ?? '';
  const [category, setCategory] = React.useState(CATEGORIES[0]);
  const [description, setDescription] = React.useState('');
  const [bookingId, setBookingId] = React.useState<string>(preselectedBooking);

  const [bookings, setBookings] = React.useState<any[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);
  // Stays true once a submitted ticket flags crisis language, until page unload.
  const [crisis, setCrisis] = React.useState(false);

  React.useEffect(() => {
    async function loadBookings() {
      const sb = supabase();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;
      const { data } = await sb
        .from('bookings')
        .select('id, short_code, scheduled_at, category:service_categories(name)')
        .eq('customer_id', user.id)
        .order('scheduled_at', { ascending: false })
        .limit(10);
      setBookings(data ?? []);
    }
    loadBookings();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          category,
          description,
          booking_id: bookingId || undefined,
        }),
      });
      if (!res.ok) throw new Error('Could not submit — check your message is at least 10 characters.');
      const payload = (await res.json()) as { crisis?: boolean };
      if (payload.crisis === true) setCrisis(true);
      setSent(true);
      setDescription('');
      setBookingId('');
      onSubmitted?.(); // the ticket list is client-fetched; refetch it
    } catch (e: any) {
      setError(userFacingError(e, 'Your ticket could not be sent. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <Card className="space-y-2 border border-hairline bg-white rounded-xl shadow-card p-6">
        <p className="text-sm font-medium text-success-deep" role="status">
          Ticket submitted — we&apos;ll reply in the app, and by email if you&apos;ve added one.
        </p>
        {crisis ? <CrisisCard /> : null}
        <Button variant="outline" size="sm" onClick={() => setSent(false)}>Raise another</Button>
      </Card>
    );
  }

  return (
    <Card className="border border-hairline bg-white shadow-card rounded-xl">
      {crisis ? (
        <div className="mb-4">
          <CrisisCard />
        </div>
      ) : null}
      <form onSubmit={submit} className="space-y-4">
        
        <Field label="What is this regarding?" htmlFor="support-category">
          <select
            id="support-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="tap w-full rounded-xl border border-hairline bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none"
          >
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>

        <Field label="Related Booking (Optional)" htmlFor="support-booking">
          <select
            id="support-booking"
            value={bookingId}
            onChange={(e) => setBookingId(e.target.value)}
            className="tap w-full rounded-xl border border-hairline bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none"
          >
            <option value="">None / Not related to a specific booking</option>
            {bookings.map((b) => (
              <option key={b.id} value={b.id}>
                {ukDate(b.scheduled_at)} - {b.category?.name} (#{b.short_code})
              </option>
            ))}
          </select>
        </Field>

        <Field label="Describe the problem" htmlFor="support-description" error={error ?? undefined}>
          <Textarea
            id="support-description"
            rows={5}
            required
            minLength={10}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Tell us what happened... (e.g. I was charged incorrectly, the provider didn't arrive, etc.)"
            className="w-full rounded-xl border border-hairline bg-white p-3 text-sm focus:border-accent focus:outline-none resize-none"
          />
        </Field>

        <div className="pt-2">
           <Button type="submit" disabled={busy || description.trim().length < 10} className="w-full">
             {busy ? 'Submitting…' : 'Submit ticket'}
           </Button>
        </div>
      </form>
    </Card>
  );
}
