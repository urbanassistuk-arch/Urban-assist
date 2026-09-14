'use client';
// Chef on Demand — unified with the flagship landing form.
// Same black/gold field system, same 52px/16px controls, same validation UX.
// Writes to chef_bookings via POST /api/chef-bookings (DB truth: bootstrap.sql).
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Minus, Plus } from 'lucide-react';
import { CUISINES, OCCASIONS, TIME_SLOTS, VENUES } from '@/lib/chef';
import { userFacingError } from '@urban-assist/utils';
import { DateField } from '../date-field';

const CTA_FILL = 'linear-gradient(135deg, #C9A227, #a87f1c)';
const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A227] focus-visible:ring-offset-2 focus-visible:ring-offset-black';

// Premium field system — identical to chef-landing.tsx field/labelCls.
const fieldBase =
  'w-full min-h-[52px] appearance-none rounded-xl border border-white/[0.14] bg-white/[0.03] px-4 py-3.5 text-[16px] leading-relaxed text-white shadow-[inset_0_1px_2px_rgba(0,0,0,0.4)] caret-[#C9A227] placeholder:text-white/35 transition duration-200 hover:border-white/25 hover:bg-white/[0.05] focus:border-[#C9A227] focus:bg-black/80 focus:outline-none focus:ring-1 focus:ring-[#C9A227]/70 user-invalid:border-red-400/70 user-invalid:bg-red-500/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A227] focus-visible:ring-offset-2 focus-visible:ring-offset-black selection:bg-[#C9A227] selection:text-black';
const labelCls = 'mb-2 block text-[13px] font-medium tracking-[-0.005em] text-white/70 sm:text-sm';

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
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
      className={`tap inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 py-2 text-[13px] font-medium transition duration-200 ${
        selected
          ? 'border-[#C9A227] bg-[#C9A227] text-black shadow-[0_8px_20px_-10px_rgba(201,162,39,0.5)]'
          : 'border-white/[0.14] bg-white/[0.03] text-white/75 hover:border-white/25 hover:bg-white/[0.06] hover:text-white'
      } ${flash ? 'select-flash' : ''} ${focusRing}`}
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
      className={`flex w-44 items-center justify-between rounded-xl border border-white/[0.14] bg-white/[0.03] px-3 py-2 ${flash ? 'select-flash' : ''}`}
      onAnimationEnd={() => setFlash(false)}
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        onClick={() => change(Math.max(min, value - 1))}
        className="tap grid h-9 w-9 place-items-center rounded-full border border-white/15 text-white hover:bg-white/5 disabled:opacity-40"
        disabled={value <= min}
      >
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <span className="tabular-nums text-[1rem] font-semibold text-white">{value}</span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => change(Math.min(max, value + 1))}
        className="tap grid h-9 w-9 place-items-center rounded-full border border-white/15 text-white hover:bg-white/5 disabled:opacity-40"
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
  defaultOccasion?: string;
  defaultCuisine?: string;
  defaultDate?: string;
  defaultGuests?: number;
  defaultNotes?: string;
}) {
  const router = useRouter();
  const [occasion, setOccasion] = React.useState(defaultOccasion ?? '');
  const [eventDate, setEventDate] = React.useState(defaultDate ?? '');
  const [timeSlot, setTimeSlot] = React.useState('dinner');
  const slotTouched = React.useRef(false);
  const [guests, setGuests] = React.useState(defaultGuests ?? 10);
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
    if (!address.trim() || address.trim().length < 3) {
      setError('Add your address or postcode so we can check coverage.');
      return;
    }
    if (!eventDate) {
      setError('Pick your event date.');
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
          address: address.trim(),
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
    <div className="relative overflow-hidden rounded-[1.75rem] border border-white/[0.14] bg-gradient-to-b from-[#171309]/95 to-black/95 p-6 shadow-[0_44px_110px_-36px_rgba(201,162,39,0.35),0_30px_70px_-30px_rgba(0,0,0,0.9)] backdrop-blur-sm sm:p-10">
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#C9A227]/70 to-transparent" />
      <form onSubmit={submit} className="space-y-8">
        {/* 01 — Occasion */}
        <fieldset>
          <legend className="flex items-center gap-2.5 text-[13px] font-medium tracking-[-0.005em] text-white/85">
            <span aria-hidden="true" className="text-[11px] font-medium tracking-[0.12em] text-[#C9A227]/85">
              01
            </span>
            Occasion
            <span aria-hidden="true" className="h-px w-10 bg-white/10" />
          </legend>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {OCCASIONS.map((o) => (
              <Chip key={o.value} selected={occasion === o.value} onClick={() => setOccasion(o.value)}>
                {o.label}
              </Chip>
            ))}
          </div>
        </fieldset>

        {/* Date + time */}
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor="chef-date" className={labelCls}>
              Event date <span aria-hidden="true" className="font-normal text-[#C9A227]">*</span>
            </label>
            <DateField
              id="chef-date"
              required
              min={today}
              value={eventDate}
              onChange={(iso) => {
                setEventDate(iso);
                if (!slotTouched.current && iso) {
                  const day = new Date(`${iso}T12:00:00`).getDay();
                  setTimeSlot(day === 0 || day === 5 || day === 6 ? 'dinner' : 'evening');
                }
              }}
              className={fieldBase}
            />
            <p className="mt-2 text-[13px] leading-snug text-white/40">Weekends fill first. Pick the closest date — we can shift on the call.</p>
          </div>

          <fieldset className="sm:col-span-1">
            <legend className={labelCls}>Time</legend>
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
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <p className={labelCls}>Guests</p>
            <Stepper label="guests" value={guests} min={1} max={500} onChange={setGuests} />
            <p className="mt-2 text-[13px] leading-snug text-white/40">2 to 20+ typical. Larger, we plan by phone.</p>
          </div>
          <div>
            <p className={labelCls}>Dishes / courses</p>
            <Stepper label="dishes" value={dishes} min={1} max={30} onChange={setDishes} />
            <p className="mt-2 text-[13px] leading-snug text-white/40">6 is a classic dinner. Adjust on the call.</p>
          </div>
        </div>

        {/* Cuisine */}
        <fieldset>
          <legend className={labelCls}>
            Cuisine — pick one or more <span aria-hidden="true" className="font-normal text-[#C9A227]">*</span>
          </legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {CUISINES.map((c) => (
              <Chip key={c} selected={cuisine.includes(c)} onClick={() => toggleCuisine(c)}>
                {c}
              </Chip>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="chef-dietary" className={labelCls}>
            Dietary / allergies <span className="font-normal text-white/40">(optional)</span>
          </label>
          <input
            id="chef-dietary"
            maxLength={500}
            placeholder="e.g. 2 guests veg, one nut allergy — leave blank if unsure"
            value={dietary}
            onChange={(e) => setDietary(e.target.value)}
            className={fieldBase}
          />
        </div>

        <fieldset>
          <legend className={labelCls}>Venue</legend>
          <div className="flex flex-wrap gap-2">
            {VENUES.map((v) => (
              <Chip key={v.value} selected={venue === v.value} onClick={() => setVenue(v.value)}>
                {v.label}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className={labelCls}>Need helper / waiter?</legend>
          <div className="flex flex-wrap gap-2">
            <Chip selected={!helper} onClick={() => setHelper(false)}>
              No — chef handles everything
            </Chip>
            <Chip selected={helper} onClick={() => setHelper(true)}>
              Yes — add 1 helper
            </Chip>
          </div>
        </fieldset>

        <div>
          <label htmlFor="chef-address" className={labelCls}>
            Address or postcode <span aria-hidden="true" className="font-normal text-[#C9A227]">*</span>
          </label>
          <input
            id="chef-address"
            required
            maxLength={300}
            autoComplete="street-address"
            placeholder="Street, area or postcode — e.g. Clapham SW11"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className={fieldBase}
            aria-describedby="chef-address-hint"
          />
          <p id="chef-address-hint" className="mt-2 text-[13px] leading-snug text-white/40">
            Same field you picked on the previous page. Expand to full street when you can.
          </p>
        </div>

        <div>
          <label htmlFor="chef-notes" className={labelCls}>
            Anything else for the chef <span className="font-normal text-white/40">(optional)</span>
          </label>
          <textarea
            id="chef-notes"
            rows={4}
            maxLength={2000}
            placeholder="Allergies, kitchen setup, timings, surprise notes — empty is fine, detail is easier on the call."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={`${fieldBase} min-h-[7.5rem] resize-y leading-[1.65]`}
            aria-describedby="chef-notes-hint"
          />
          {error && (
            <p role="alert" className="mt-2 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-[13px] leading-relaxed text-red-200">
              {error}
            </p>
          )}
          <p id="chef-notes-hint" className="mt-2 text-[13px] leading-snug text-white/40">
            Carries anything you wrote on the previous page. Edit freely.
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-5 py-4">
          <p className="text-[14px] font-medium leading-relaxed text-white/80">Free to enquire. Fixed price agreed on the call.</p>
          <p className="mt-1 text-[13px] leading-relaxed text-white/45">No payment until you confirm. Cancel free any time before that. We call within one working day.</p>
        </div>

        <button
          type="submit"
          disabled={busy}
          style={{ backgroundImage: CTA_FILL }}
          className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full px-8 py-3.5 text-sm font-semibold text-black shadow-[0_14px_30px_-10px_rgba(201,162,39,0.45)] transition hover:brightness-[1.07] hover:shadow-[0_18px_38px_-10px_rgba(201,162,39,0.55)] active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 ${focusRing}`}
        >
          {busy ? 'Sending…' : 'Submit request — no payment now'}
        </button>
      </form>
    </div>
  );
}
