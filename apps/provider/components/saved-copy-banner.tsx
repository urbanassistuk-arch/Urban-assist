'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { savedCopyTimestamp } from '../lib/saved-pages';
import { useConnectivity } from '../lib/connectivity';

/**
 * Says so when the page on screen is a saved copy (the service worker served
 * it because the network failed or was too slow). Details may be out of date,
 * so the provider is told when it was saved and can reload once signal is back.
 */
export function SavedCopyBanner() {
  const [cachedAt, setCachedAt] = React.useState<number | null>(null);
  const { isOffline } = useConnectivity();
  const pathname = usePathname();
  const firstPath = React.useRef(pathname);

  React.useEffect(() => {
    let alive = true;
    void savedCopyTimestamp().then((at) => {
      if (alive) setCachedAt(at);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Only the document the SW served is a saved copy; a later soft navigation
  // fetched fresh data (or failed loudly), so the notice no longer applies.
  if (!cachedAt || pathname !== firstPath.current) return null;

  const time = new Date(cachedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return (
    <p
      role="status"
      aria-live="polite"
      className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-amber/10 px-4 py-3 text-body-sm font-semibold text-amber-deeper"
    >
      <span>Saved copy from {time} — details may have changed.</span>
      {!isOffline && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="tap shrink-0 rounded-full px-3 py-1 underline underline-offset-2"
        >
          Refresh
        </button>
      )}
    </p>
  );
}
