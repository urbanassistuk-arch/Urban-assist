'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Field, Input, Textarea } from '@urban-assist/ui';

const EVENT_TYPES = [
  { value: 'dinner_party', label: 'Dinner party' },
  { value: 'birthday', label: 'Birthday celebration' },
  { value: 'corporate', label: 'Corporate event' },
  { value: 'wedding', label: 'Wedding' },
  { value: 'meal_prep', label: 'Weekly meal prep' },
  { value: 'other', label: 'Something else' },
];

const BUDGETS = ['Under £300', '£300–£600', '£600–£1,000', '£1,000+', 'Not sure yet'];

export function EnquiryForm() {
  const router = useRouter();
  const [eventType, setEventType] = React.useState(EVENT_TYPES[0].value);
  const [eventDate, setEventDate] = React.useState('');
  const [guestCount, setGuestCount] = React.useState('');
  const [cuisine, setCuisine] = React.useState('');
  const [dietary, setDietary] = React.useState('');
  const [budget, setBudget] = React.useState('');
  const [postcode, setPostcode] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/chef-enquiry', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          event_type: eventType,
          event_date: eventDate,
          guest_count: Number(guestCount),
          cuisine_preferences: cuisine || undefined,
          dietary_requirements: dietary || undefined,
          budget_indication: budget || undefined,
          postcode: postcode || undefined,
          notes: notes || undefined,
        }),
      });
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      if (!res.ok) throw new Error('Could not send your enquiry — please check the details and try again.');
      const { id } = await res.json();
      router.push(`/private-chef/thanks?ref=${id.slice(0, 8).toUpperCase()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      setBusy(false);
    }
  }

  return (
    <Card className="border border-hairline bg-white shadow-card rounded-xl">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="What's the occasion?" htmlFor="chef-event-type">
            <select
              id="chef-event-type"
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              className="tap w-full rounded-xl border border-hairline bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none"
            >
              {EVENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Event date" htmlFor="chef-event-date">
            <Input
              id="chef-event-date"
              type="date"
              required
              min={today}
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
            />
          </Field>
          <Field label="Number of guests" htmlFor="chef-guests">
            <Input
              id="chef-guests"
              type="number"
              required
              min={1}
              max={500}
              inputMode="numeric"
              placeholder="e.g. 8"
              value={guestCount}
              onChange={(e) => setGuestCount(e.target.value)}
            />
          </Field>
          <Field label="Budget in mind (optional)" htmlFor="chef-budget">
            <select
              id="chef-budget"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="tap w-full rounded-xl border border-hairline bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none"
            >
              <option value="">Prefer to discuss</option>
              {BUDGETS.map((b) => <option key={b}>{b}</option>)}
            </select>
          </Field>
        </div>

        <Field label="Cuisine preferences (optional)" htmlFor="chef-cuisine">
          <Input
            id="chef-cuisine"
            maxLength={500}
            placeholder="e.g. Italian tasting menu, modern British, South Indian…"
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
          />
        </Field>

        <Field label="Dietary requirements (optional)" htmlFor="chef-dietary">
          <Input
            id="chef-dietary"
            maxLength={500}
            placeholder="e.g. two vegetarian guests, one nut allergy"
            value={dietary}
            onChange={(e) => setDietary(e.target.value)}
          />
        </Field>

        <Field label="Event postcode (optional)" htmlFor="chef-postcode">
          <Input
            id="chef-postcode"
            maxLength={10}
            autoComplete="postal-code"
            placeholder="e.g. SW1A 1AA"
            value={postcode}
            onChange={(e) => setPostcode(e.target.value)}
            className="sm:max-w-[200px]"
          />
        </Field>

        <Field label="Anything else? (optional)" htmlFor="chef-notes">
          <Textarea
            id="chef-notes"
            rows={3}
            maxLength={2000}
            placeholder="Kitchen setup, timings, the vibe you're after…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-hairline bg-white p-3 text-sm focus:border-accent focus:outline-none resize-none"
          />
        </Field>

        {error && <p className="text-xs text-danger">{error}</p>}

        <div className="pt-1">
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Sending…' : 'Send enquiry — we’ll call you'}
          </Button>
          <p className="mt-2 text-center text-[11px] text-muted">
            No payment now. We call within 2 hours to build your quote.
          </p>
        </div>
      </form>
    </Card>
  );
}
