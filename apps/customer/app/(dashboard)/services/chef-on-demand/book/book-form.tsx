'use client';
// Chef on Demand booking request (wireframe S3). Every field is a pricing
// variable for the admin's call (annotation 6). Deliberately NO price field
// and NO payment step (annotation 7) — the dashed note replaces the total box.
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Minus, Plus } from 'lucide-react';
import { Button, Card, Field, Input, Textarea } from '@urban-assist/ui';
import { CUISINES, OCCASIONS, TIME_SLOTS, VENUES } from '@/lib/chef';
import { userFacingError } from '@urban-assist/utils';

const SELECTED = 'border-ink bg-ink font-bold text-bg';
const UNSELECTED = 'border-hairline bg-white text-muted';

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  // Ember ring flash on selection — one-shot, reset on animation end so the
  // next tap can replay it.
  const [flash, setFlash] = React.useState(false);
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => {
        setFlash(true);
        onClick();
      }}
      onAnimationEnd={() => setFlash(false)}
      className={`tap rounded-full border-2 px-3.5 py-1.5 text-meta transition ${selected ? SELECTED : UNSELECTED} ${flash ? 'select-flash' : ''}`}
    >
      {children}
    </button>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const [flash, setFlash] = React.useState(false);
  const change = (n: number) => {
    setFlash(true);
    onChange(n);
  };
  return (
    <div
      className={`flex w-40 items-center justify-between rounded-xl border border-hairline bg-white px-3 py-2 ${flash ? 'select-flash' : ''}`}
      onAnimationEnd={() => setFlash(false)}
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        onClick={() => change(Math.max(min, value - 1))}
        className="tap grid h-7 w-7 place-items-center rounded-full border border-hairline text-ink disabled:opacity-40"
        disabled={value <= min}
      >
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <span className="font-mono-utility text-body font-extrabold text-ink">{value}</span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => change(Math.min(max, value + 1))}
        className="tap grid h-7 w-7 place-items-center rounded-full border border-hairline text-ink disabled:opacity-40"
        disabled={value >= max}
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function BookChefForm({
  defaultAddress = '',
  defaultOccasion,
  defaultCuisine,
  defaultDate,
  defaultGuests,
  defaultNotes,
}: {
  defaultAddress?: string;
  /** Validated upstream against OCCASIONS / CUISINES (deep-link prefills). */
  defaultOccasion?: string;
  defaultCuisine?: string;
  /** Handed over by the landing page's enquiry form, re-validated upstream. */
  defaultDate?: string;
  defaultGuests?: number;
  defaultNotes?: string;
}) {
  const router = useRouter();
  const [occasion, setOccasion] = React.useState(defaultOccasion ?? '');
  const [eventDate, setEventDate] = React.useState(defaultDate ?? '');
  const [timeSlot, setTimeSlot] = React.useState('dinner');
  // Slot heuristic (spec §3C): weekend events default to dinner, weekday ones
  // to evening — but never override a slot the user picked themselves.
  const slotTouched = React.useRef(false);
  const [guests, setGuests] = React.useState(defaultGuests ?? 12);
  const [cuisine, setCuisine] = React.useState<string[]>(defaultCuisine ? [defaultCuisine] : []);
  const [dishes, setDishes] = React.useState(6);
  const [venue, setVenue] = React.useState('home_kitchen');
  const [helper, setHelper] = React.useState(false);
  const [dietary, setDietary] = React.useState('');
  const [address, setAddress] = React.useState(defaultAddress);
  const [notes, setNotes] = React.useState(defaultNotes ?? '');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  function toggleCuisine(c: string) {
    setCuisine((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!occasion) {
      setError("Pick the occasion — it's the first thing our booking manager asks.");
      return;
    }
    if (cuisine.length === 0) {
      setError('Pick at least one cuisine so our chef knows where to start.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/chef-bookings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          event_type: occasion,
          event_date: eventDate,
          time_slot: timeSlot,
          guest_count: guests,
          cuisine,
          dishes_count: dishes,
          venue_type: venue,
          helpers_count: helper ? 1 : 0,
          address,
          dietary_requirements: dietary || undefined,
          notes: notes || undefined,
        }),
      });
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      if (!res.ok) throw new Error('Could not send your request — please check the details and try again.');
      const { id } = await res.json();
      router.push(`/bookings/chef/${id}`);
    } catch (err) {
      setError(userFacingError(err, 'Your request could not be sent. Please try again.'));
      setBusy(false);
    }
  }

  return (
    <Card className="rounded-xl border border-hairline bg-white shadow-card">
      <form onSubmit={submit} className="space-y-5">
        <fieldset>
          <legend className="mb-2 block text-sm font-medium text-ink">Occasion</legend>
          <div className="flex flex-wrap gap-2">
            {OCCASIONS.map((o) => (
              <Chip key={o.value} selected={occasion === o.value} onClick={() => setOccasion(o.value)}>
                {o.label}
              </Chip>
            ))}
          </div>
        </fieldset>

        <Field label="Event date" htmlFor="chef-date">
          <Input
            id="chef-date"
            type="date"
            required
            min={today}
            value={eventDate}
            onChange={(e) => {
              setEventDate(e.target.value);
              if (!slotTouched.current && e.target.value) {
                const day = new Date(`${e.target.value}T12:00:00`).getDay();
                setTimeSlot(day === 0 || day === 5 || day === 6 ? 'dinner' : 'evening');
              }
            }}
            className="sm:max-w-[240px]"
          />
        </Field>

        <fieldset>
          <legend className="mb-2 block text-sm font-medium text-ink">Time slot</legend>
          <div className="flex flex-wrap gap-2">
            {TIME_SLOTS.map((s) => (
              <Chip
                key={s.value}
                selected={timeSlot === s.value}
                onClick={() => {
                  slotTouched.current = true;
                  setTimeSlot(s.value);
                }}
              >
                {s.label}
              </Chip>
            ))}
          </div>
        </fieldset>

        <Field label="Number of guests" htmlFor="chef-guests">
          <Stepper label="guests" value={guests} min={1} max={500} onChange={setGuests} />
        </Field>

        <fieldset>
          <legend className="mb-2 block text-sm font-medium text-ink">Cuisine (pick one or more)</legend>
          <div className="flex flex-wrap gap-2">
            {CUISINES.map((c) => (
              <Chip key={c} selected={cuisine.includes(c)} onClick={() => toggleCuisine(c)}>
                {c}
              </Chip>
            ))}
          </div>
        </fieldset>

        <Field label="Dietary requirements (optional)" htmlFor="chef-dietary">
          <Input
            id="chef-dietary"
            maxLength={500}
            placeholder="e.g. 2 guests veg, one nut allergy"
            value={dietary}
            onChange={(e) => setDietary(e.target.value)}
          />
        </Field>

        <Field label="Approx. dishes / courses" htmlFor="chef-dishes">
          <Stepper label="dishes" value={dishes} min={1} max={30} onChange={setDishes} />
        </Field>

        <fieldset>
          <legend className="mb-2 block text-sm font-medium text-ink">Venue</legend>
          <div className="flex flex-wrap gap-2">
            {VENUES.map((v) => (
              <Chip key={v.value} selected={venue === v.value} onClick={() => setVenue(v.value)}>
                {v.label}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 block text-sm font-medium text-ink">Need helper / waiter?</legend>
          <div className="flex flex-wrap gap-2">
            <Chip selected={!helper} onClick={() => setHelper(false)}>No</Chip>
            <Chip selected={helper} onClick={() => setHelper(true)}>Yes (+1 helper)</Chip>
          </div>
        </fieldset>

        <Field label="Location" htmlFor="chef-address">
          <Input
            id="chef-address"
            required
            maxLength={300}
            autoComplete="street-address"
            placeholder="Flat / area / landmark…"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </Field>

        <Field label="Notes (anything else for the chef)" htmlFor="chef-notes" error={error ?? undefined}>
          <Textarea
            id="chef-notes"
            rows={3}
            maxLength={2000}
            placeholder="e.g. Surprise party — please call before arriving"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full resize-none rounded-xl border border-hairline bg-white p-3 text-sm focus:border-accent focus:outline-none"
          />
        </Field>

        <p className="rounded-lg border border-dashed border-hairline bg-bg px-3 py-2.5 text-meta leading-relaxed text-muted">
          Our team will <strong className="text-ink">call you within 30 min</strong> to finalize the
          menu &amp; exact price. No payment now.
        </p>

        <Button type="submit" disabled={busy} className="w-full">
          {busy ? 'Sending…' : 'Submit Request'}
        </Button>
      </form>
    </Card>
  );
}
