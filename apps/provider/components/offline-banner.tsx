'use client';
import * as React from 'react';
import { useSyncExternalStore } from 'react';
import { outbox, OUTBOX_CHANGED } from '../lib/outbox';

function subscribe(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getSnapshot() {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function getServerSnapshot() {
  return true;
}

/** Number of queued job events, refreshed whenever the outbox changes. */
function useQueuedCount(active: boolean): number {
  const [count, setCount] = React.useState(0);
  React.useEffect(() => {
    if (!active) return;
    let alive = true;
    const refresh = () => {
      void outbox.list().then((entries) => {
        if (alive) setCount(entries.length);
      });
    };
    refresh();
    window.addEventListener(OUTBOX_CHANGED, refresh);
    return () => {
      alive = false;
      window.removeEventListener(OUTBOX_CHANGED, refresh);
    };
  }, [active]);
  return count;
}

export function OfflineBanner() {
  const isOnline = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const queued = useQueuedCount(!isOnline);

  if (isOnline) return null;

  return (
    <p
      role="status"
      aria-label="Offline status"
      className="mb-4 rounded-xl bg-amber/10 px-4 py-3 text-body-sm font-semibold text-amber-deeper"
    >
      {queued > 0
        ? `You're offline — ${queued} job ${queued === 1 ? 'update' : 'updates'} will be sent when you reconnect.`
        : "You're offline — job updates will be sent when you reconnect."}
    </p>
  );
}
