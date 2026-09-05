'use client';
// Shared add-address form: postcode → Find → pick a premise → save.
// Used by the booking flow and the account page.
//
// Postcode-first is the UK convention (and the fastest path on a phone): the
// customer types 7 characters instead of a full address. The lookup already
// returned `addresses[]` — the form just never rendered them, so everyone typed
// their street name anyway.

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button, Field, Input, Spinner, cn } from '@urban-assist/ui';
import { UK_POSTCODE_RE } from '@urban-assist/utils';
import type { PostcodeAddress } from '@urban-assist/integrations/postcode';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { ensureCoords } from '../lib/ensure-coords';

const POSTCODE_ERROR = 'Enter a valid UK postcode, for example EC1A 1BB';
/** Guest draft: what they typed survives the sign-in round trip. */
const DRAFT_KEY = 'ua_address_draft';

/** The postcode the header gate already collected (PostcodeGate writes `ua_location`). */
function savedPostcode(): string {
  try {
    const raw = localStorage.getItem('ua_location');
    const pc = raw ? JSON.parse(raw)?.postcode : null;
    return typeof pc === 'string' ? pc.toUpperCase() : '';
  } catch {
    return '';
  }
}

export function AddressForm({
  onAdded,
  onCancel,
}: {
  onAdded: (id: string) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [pc, setPc] = React.useState('');
  const [label, setLabel] = React.useState('Home');
  const [line1, setLine1] = React.useState('');
  const [line2, setLine2] = React.useState('');
  const [city, setCity] = React.useState('');
  const [lat, setLat] = React.useState<number | null>(null);
  const [lng, setLng] = React.useState<number | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [looking, setLooking] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const [candidates, setCandidates] = React.useState<PostcodeAddress[] | null>(null);
  const [picked, setPicked] = React.useState<number | null>(null);
  /** Manual entry: either chosen by the customer, or forced when we have no list. */
  const [manual, setManual] = React.useState(false);

  const radioName = React.useId();
  const postcodeId = React.useId();

  // Pre-fill: a guest draft stashed before sign-in wins, then the postcode the
  // header gate already asked for. Either way the customer does not type the
  // same seven characters twice (UA-45).
  React.useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        sessionStorage.removeItem(DRAFT_KEY);
        const d = JSON.parse(raw);
        if (typeof d?.pc === 'string') setPc(d.pc);
        if (typeof d?.label === 'string') setLabel(d.label);
        if (typeof d?.line1 === 'string') setLine1(d.line1);
        if (typeof d?.line2 === 'string') setLine2(d.line2);
        if (typeof d?.city === 'string') setCity(d.city);
        if (d?.line1 || d?.city) setManual(true);
        return;
      }
    } catch {
      /* corrupt draft — fall through to the saved postcode */
    }
    const saved = savedPostcode();
    if (saved) setPc(saved);
  }, []);

  // Validate on blur and on Find, never on the first keystroke: a half-typed
  // "EC1" is not an error yet.
  function validatePostcode(): boolean {
    if (UK_POSTCODE_RE.test(pc)) return true;
    setErr(POSTCODE_ERROR);
    return false;
  }

  async function lookup() {
    if (!validatePostcode()) return;
    setLooking(true);
    setErr(null);
    setCandidates(null);
    setPicked(null);
    // Clear coords from any previous lookup — a failed lookup for a new postcode
    // must not save the old postcode's lat/lng (provider matching is radius-based).
    setLat(null);
    setLng(null);
    try {
      const r = await fetch(`/api/postcode/${encodeURIComponent(pc)}`);
      if (!r.ok) throw new Error('We could not find that postcode. Check it and try again.');
      const j = await r.json();
      setLat(j.lat);
      setLng(j.lng);
      const list: PostcodeAddress[] = j.addresses ?? [];
      if (list.length > 0) {
        setCandidates(list);
        setManual(false);
      } else {
        // No premium lookup configured for this postcode — type it in, but keep
        // the district so the city field is not left to guesswork.
        setManual(true);
        if (!city) setCity(j.admin_district ?? j.admin_ward ?? '');
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLooking(false);
    }
  }

  function pick(i: number) {
    const a = candidates![i]!;
    setPicked(i);
    setLine1(a.line1);
    setLine2(a.line2 ?? '');
    setCity(a.city);
  }

  const showFields = manual || picked !== null;

  async function save() {
    // Defense in depth: lookup() validates, but both manual-entry paths bypass
    // it. A non-UK postcode (e.g. India's 700001) would otherwise insert with
    // null lat/lng and silently break radius-based provider matching.
    if (!validatePostcode()) return;
    // Coverage gate (default off): refuse to save an uncovered postcode with
    // an alert naming the recovery. Fail-open when the lookup itself is down.
    if (process.env.NEXT_PUBLIC_COVERAGE_GATE === 'on') {
      try {
        const r = await fetch(`/api/postcode/${encodeURIComponent(pc)}`);
        const j = await r.json().catch(() => null);
        if (r.ok && j && j.covered === false) {
          setErr(`We don't cover ${pc.toUpperCase()} yet — email support@urbanassist.co.uk and we'll tell you when we do.`);
          return;
        }
      } catch {
        /* coverage outage — do not block saving */
      }
    }
    setBusy(true);
    setErr(null);
    try {
      const { data: { user } } = await supabase().auth.getUser();
      if (!user) {
        // Guests reach the wizard now (UA-04); saving an address is the first
        // thing that needs an account. Keep what they typed and come back here.
        try {
          sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ pc, label, line1, line2, city }));
        } catch {
          /* best-effort */
        }
        const redirect = encodeURIComponent(window.location.pathname + window.location.search);
        router.push(`/login?redirect=${redirect}`);
        return;
      }
      // Throws rather than inserting without coordinates: a coordinate-less
      // address is the bug this closes, so saving one anyway would defeat it.
      const coords = await ensureCoords(pc, lat, lng);
      const { data, error } = await supabase()
        .from('addresses')
        .insert({
          profile_id: user.id,
          label,
          line1,
          line2: line2 || null,
          city,
          postcode: pc.toUpperCase(),
          lat: coords.lat,
          lng: coords.lng,
          is_default: true,
        })
        .select()
        .single();
      if (error) throw error;
      onAdded(data.id);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-hairline bg-white p-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Label">
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            autoComplete="off"
          />
        </Field>
        {/* The Input is Field's direct child so the label and the error id
            land on the input itself — wrapped in a flex row, Field's clone
            used to put the id on the wrapper div. The Find button sits beside
            the Field instead, bottom-aligned with the input. */}
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Field label="Postcode">
              <Input
                id={postcodeId}
                value={pc}
                onChange={(e) => {
                  setPc(e.target.value.toUpperCase());
                  if (err === POSTCODE_ERROR) setErr(null);
                }}
                onBlur={() => {
                  if (pc) validatePostcode();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    lookup();
                  }
                }}
                placeholder="EC1A 1BB"
                autoComplete="postal-code"
                inputMode="text"
                aria-invalid={err ? true : undefined}
                aria-describedby={err ? 'address-error' : undefined}
              />
            </Field>
          </div>
          <Button type="button" variant="outline" onClick={lookup} disabled={looking || !pc}>
            {looking ? <Spinner label="Searching" /> : 'Find'}
          </Button>
        </div>
      </div>

      {candidates && candidates.length > 0 && (
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 text-xs font-medium text-muted">
            {candidates.length} address{candidates.length === 1 ? '' : 'es'} at {pc.toUpperCase()}
          </legend>
          <div className="max-h-56 overflow-y-auto rounded-xl border border-hairline">
            {candidates.map((a, i) => (
              <label
                key={a.formatted + i}
                className={cn(
                  'tap flex cursor-pointer items-center gap-3 border-b border-hairline px-3 py-2.5 text-sm last:border-b-0 transition duration-fast',
                  picked === i ? 'bg-accent/10 font-medium text-ink' : 'hover:bg-bg',
                )}
              >
                <input
                  type="radio"
                  name={radioName}
                  checked={picked === i}
                  onChange={() => pick(i)}
                  className="h-4 w-4 shrink-0 accent-[rgb(var(--accent))]"
                />
                <span>{a.formatted}</span>
              </label>
            ))}
          </div>
          {!manual && (
            <button
              type="button"
              onClick={() => setManual(true)}
              className="text-xs font-medium text-accent-deep underline underline-offset-2"
            >
              My address is not listed — enter it manually
            </button>
          )}
        </fieldset>
      )}

      {showFields && (
        <div className="space-y-2">
          <Field label="Address line 1">
            <Input
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
              placeholder="Flat 3, 12 Example Street"
              autoComplete="address-line1"
            />
          </Field>
          <Field label="Address line 2 (optional)">
            <Input
              value={line2}
              onChange={(e) => setLine2(e.target.value)}
              autoComplete="address-line2"
            />
          </Field>
          <Field label="Town / city">
            <Input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              autoComplete="address-level2"
            />
          </Field>
        </div>
      )}

      {err && (
        <p id="address-error" role="alert" className="text-xs font-medium text-danger">
          {err}
        </p>
      )}

      {/* Map preview only when a map can actually render — the keyless
          fallback was a "MAP PREVIEW Lat/Lng" developer placeholder. */}
      {lat && lng && process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ? (
        <div className="relative mt-2 h-48 overflow-hidden rounded-xl border border-hairline skeleton-shimmer">
          <img
            alt={`Map of ${pc.toUpperCase()}`}
            width={640}
            height={320}
            loading="lazy"
            className="h-full w-full object-cover"
            referrerPolicy="no-referrer"
            src={`https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=16&size=640x320&scale=2&key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}`}
          />
        </div>
      ) : null}

      <div className="flex gap-2 pt-1">
        <Button onClick={save} disabled={busy || !pc || !line1 || !city || !UK_POSTCODE_RE.test(pc)}>
          {busy && <Spinner />}
          {busy ? 'Saving…' : 'Save address'}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
      {!candidates && !manual && (
        <p className="text-xs text-muted">
          Enter your postcode and choose Find — we will look up the address for you.{' '}
          <button
            type="button"
            onClick={() => setManual(true)}
            className="font-medium text-accent-deep underline underline-offset-2"
          >
            Enter it manually
          </button>
          .
        </p>
      )}
    </div>
  );
}
