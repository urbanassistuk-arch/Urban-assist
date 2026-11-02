'use client';

import * as React from 'react';
import { outbox, OUTBOX_CHANGED } from '../lib/outbox';
import { useConnectivity } from '../lib/connectivity';

function useOutboxCounts(): { queued: number; dead: number } {
  const [counts, setCounts] = React.useState({ queued: 0, dead: 0 });
  React.useEffect(() => {
    let alive = true;
    const refresh = () => {
      void Promise.all([outbox.list(), outbox.listDead()]).then(([queued, dead]) => {
        if (alive) setCounts({ queued: queued.length, dead: dead.length });
      });
    };
    refresh();
    window.addEventListener(OUTBOX_CHANGED, refresh);
    return () => {
      alive = false;
      window.removeEventListener(OUTBOX_CHANGED, refresh);
    };
  }, []);
  return counts;
}

export function OfflineBanner() {
  const { state, rttMs } = useConnectivity();
  const { queued, dead } = useOutboxCounts();

  // Online with no items needing attention remains invisible
  if (state === 'online' && dead === 0) return null;

  let message: string;
  let ariaLabel: string;

  if (state === 'online') {
    ariaLabel = 'Saved updates';
    message =
      dead === 1
        ? '1 saved job update needs attention — open the job to fix it.'
        : `${dead} saved job updates need attention — open the job to fix them.`;
  } else if (state === 'weak') {
    ariaLabel = 'Weak connection';
    if (dead > 0) {
      message =
        dead === 1
          ? 'Weak connection — 1 saved job update needs attention before it can be sent.'
          : `Weak connection — ${dead} saved job updates need attention before they can be sent.`;
    } else if (queued > 0) {
      message = `Weak connection (${rttMs ?? 'high'}ms) — ${queued} job ${queued === 1 ? 'update' : 'updates'} queued and syncing.`;
    } else {
      message = 'Weak connection — actions may take longer to sync.';
    }
  } else {
    // Offline state — verbatim preservation of existing test contracts
    ariaLabel = 'Offline status';
    if (dead > 0 && queued > 0) {
      message = `You're offline — ${queued} job ${queued === 1 ? 'update' : 'updates'} queued, and ${dead} ${dead === 1 ? 'needs' : 'need'} attention first.`;
    } else if (dead > 0) {
      message =
        dead === 1
          ? "You're offline — 1 saved job update needs attention before it can be sent."
          : `You're offline — ${dead} saved job updates need attention before they can be sent.`;
    } else if (queued > 0) {
      message = `You're offline — ${queued} job ${queued === 1 ? 'update' : 'updates'} will be sent when you reconnect.`;
    } else {
      message = "You're offline — job updates will be sent when you reconnect.";
    }
  }

  return (
    <p
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
      className="mb-4 flex items-center justify-between rounded-xl bg-amber/10 px-4 py-3 text-body-sm font-semibold text-amber-deeper"
    >
      <span>{message}</span>
      {state === 'weak' && (
        <span className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-amber-deep/15 px-2 py-0.5 text-caption font-bold uppercase tracking-wider text-amber-deeper">
          <span className="h-2 w-2 animate-pulse rounded-full bg-amber-deep" />
          Weak
        </span>
      )}
    </p>
  );
}
