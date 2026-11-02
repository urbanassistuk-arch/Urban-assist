'use client';

import * as React from 'react';
import { netFetch } from '../lib/net';
import { postCurrentLocation } from '../lib/post-location';

/** Dispatched by the dashboard toggle so the heartbeat knows the online state. */
export const ONLINE_CHANGED_EVENT = 'provider:online-changed';
export const HEARTBEAT_INTERVAL_MS = 10 * 60 * 1000;

/**
 * While the app is open, tell the server every 10 min that this provider is
 * still here (P3b). Matching skips providers silent for 3h and ignores
 * locations older than 2h, so without this an open, waiting provider would
 * quietly stop getting offers.
 *
 *  - liveness (`{ heartbeat: true }` → last_seen_at): always, no GPS needed;
 *  - location: only while ONLINE — an offline provider is never tracked.
 *
 * Timers pause with the app in the background; on return a heartbeat fires at
 * once if one is due, so reopening the app restores eligibility immediately.
 */
export function PresenceHeartbeat({ initialOnline }: { initialOnline: boolean }) {
  const online = React.useRef(initialOnline);
  const last = React.useRef(0);

  React.useEffect(() => {
    const beat = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - last.current < HEARTBEAT_INTERVAL_MS - 5_000) return;
      last.current = Date.now();
      void netFetch('/api/online', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ heartbeat: true }),
        idempotent: true,
        maxRetries: 1,
      });
      if (online.current) void postCurrentLocation();
    };
    const onOnlineChanged = (e: Event) => {
      online.current = Boolean((e as CustomEvent<{ online?: boolean }>).detail?.online);
    };

    beat();
    const timer = setInterval(beat, HEARTBEAT_INTERVAL_MS);
    document.addEventListener('visibilitychange', beat);
    window.addEventListener(ONLINE_CHANGED_EVENT, onOnlineChanged);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', beat);
      window.removeEventListener(ONLINE_CHANGED_EVENT, onOnlineChanged);
    };
  }, []);

  return null;
}
