'use client';
import { useSyncExternalStore } from 'react';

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

export function OfflineBanner() {
  const isOnline = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (isOnline) return null;

  return (
    <p
      role="status"
      aria-label="Offline status"
      className="mb-4 rounded-xl bg-amber/10 px-4 py-3 text-body-sm font-semibold text-amber-deeper"
    >
      You&apos;re offline — job updates will not save until you reconnect.
    </p>
  );
}
