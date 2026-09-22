'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { MapPin, ArrowRight, Loader2 } from 'lucide-react';
import { UK_POSTCODE_RE } from '@urban-assist/utils';

interface PostcodeGateProps {
  /** Placeholder text for the input */
  placeholder?: string;
  /** CSS class for the outer wrapper */
  className?: string;
  /** Visual variant: 'hero' for the desktop landing, 'compact' for the mobile header */
  variant?: 'hero' | 'compact';
  /** When set, called with the stored location after a valid postcode instead of navigating to /services. */
  onSuccess?: (location: { postcode: string; region: string }) => void;
}

const FORMAT_ERROR = 'Enter a full UK postcode, e.g. SW1A 1AA';

export function PostcodeGate({
  placeholder = 'Enter your postcode',
  className = '',
  variant = 'hero',
  onSuccess,
}: PostcodeGateProps) {
  const [postcode, setPostcode] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const router = useRouter();

  const inputId = variant === 'compact' ? 'mobile-postcode' : 'hero-postcode';
  const errorId = `${inputId}-error`;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = postcode.replace(/\s+/g, '').toUpperCase();
    // Format check first: a typo or a partial postcode is an inline error, not
    // a trip to /coming-soon. Only a real lookup miss means "not covered".
    if (!UK_POSTCODE_RE.test(cleaned)) {
      setError(FORMAT_ERROR);
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const res = await fetch(`/api/postcode/${encodeURIComponent(cleaned)}`);
      if (res.status === 404) {
        // Well-formed but unknown / not serviceable
        router.push(`/coming-soon?postcode=${encodeURIComponent(cleaned)}`);
        return;
      }
      if (!res.ok) {
        setError('We could not check that postcode. Please try again.');
        return;
      }

      // Valid postcode — store in localStorage so the app remembers location
      const data = await res.json();
      // Coverage gate (default off): on, an uncovered postcode is a trip to
      // /coming-soon; off, the RPC result is only logged and the funnel stays
      // open. The owner flips NEXT_PUBLIC_COVERAGE_GATE after reading the
      // live coverage inventory.
      if (process.env.NEXT_PUBLIC_COVERAGE_GATE === 'on' && data.covered === false) {
        router.push(`/coming-soon?postcode=${encodeURIComponent(cleaned)}`);
        return;
      }
      // No log here: the postcode is PII and the console ships to the log
      // drain via the Sentry tunnel. Gate-off continuation needs no record.
      const stored = {
        postcode: data.postcode,
        lat: data.lat,
        lng: data.lng,
        region: data.admin_district ?? data.admin_ward ?? data.region ?? '',
      };
      localStorage.setItem('ua_location', JSON.stringify(stored));

      if (onSuccess) {
        onSuccess({ postcode: stored.postcode, region: stored.region });
      } else {
        // Navigate to browse services
        router.push('/services');
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (variant === 'compact') {
    return (
      <form onSubmit={handleSubmit} className={className} noValidate>
        <label htmlFor={inputId} className="sr-only">Your postcode</label>
        <div className="relative">
          <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id={inputId}
            type="text"
            inputMode="text"
            autoComplete="postal-code"
            value={postcode}
            onChange={(e) => { setPostcode(e.target.value.toUpperCase()); setError(null); }}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="min-h-12 w-full rounded-xl border border-transparent bg-white py-3 pl-10 pr-14 text-base font-semibold uppercase tracking-[0.03em] text-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
          <button
            type="submit"
            disabled={busy}
            className="absolute right-0.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-[10px] bg-accent text-on-accent transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={busy ? 'Checking postcode' : 'Check postcode'}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
        {error && (
          <p id={errorId} className="mt-2 rounded-lg bg-white px-3 py-2 text-meta font-semibold text-danger" role="alert">
            {error}
          </p>
        )}
      </form>
    );
  }

  // Hero variant (desktop)
  return (
    <form onSubmit={handleSubmit} className={`w-full max-w-md ${className}`} noValidate>
      <label htmlFor={inputId} className="mb-2 block text-body-sm font-semibold text-ink">
        Check if we serve your area
      </label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id={inputId}
            type="text"
            autoComplete="postal-code"
            value={postcode}
            onChange={(e) => { setPostcode(e.target.value.toUpperCase()); setError(null); }}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="w-full rounded-xl border border-input-border bg-white py-3 pl-10 pr-4 text-base text-ink placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="flex items-center gap-2 rounded-xl bg-accent px-5 py-3 text-body-sm font-bold text-on-accent transition hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <>Check <ArrowRight className="h-4 w-4" aria-hidden="true" /></>
          )}
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-meta font-semibold text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
