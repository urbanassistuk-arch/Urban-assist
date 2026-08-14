'use client';

import * as React from 'react';
import { MapPin } from 'lucide-react';
import { PostcodeGate } from '../postcode-gate';

interface StoredLocation {
  postcode?: string;
  region?: string;
}

/** Shows the saved service area (PostcodeGate writes `ua_location`) with a
    Change action; falls back to the postcode gate when nothing is saved. */
export function LocationBar() {
  const [location, setLocation] = React.useState<StoredLocation | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem('ua_location');
      if (raw) setLocation(JSON.parse(raw));
    } catch {
      // Corrupt entry — treat as unset.
    }
    setHydrated(true);
  }, []);

  // Avoid a gate→bar flash before localStorage is read.
  if (!hydrated) return <div className="h-12" aria-hidden="true" />;

  if (editing || !location?.postcode) {
    return (
      <PostcodeGate
        variant="compact"
        className="max-w-md"
        placeholder="e.g. SW1A 1AA"
        onSuccess={(loc) => {
          setLocation(loc);
          setEditing(false);
        }}
      />
    );
  }

  return (
    <div className="flex min-h-12 items-center gap-2 text-[13px] font-semibold text-ink">
      <MapPin className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
      <span className="uppercase tracking-[0.03em]">{location.postcode}</span>
      {location.region && (
        <span className="truncate font-medium text-muted">· {location.region}</span>
      )}
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="tap ml-1 shrink-0 rounded-lg border border-hairline bg-white px-2.5 py-1 text-[12px] font-bold text-ink transition active:scale-[0.98]"
      >
        Change
      </button>
    </div>
  );
}
