'use client';

import * as React from 'react';
import { Button } from './primitives';

// Maintenance mode + force-reload for a web-only product (PR3, module 16 of
// the admin plan). The app polls /api/platform-status (unauthenticated,
// server-cached 30 s) once a minute and whenever the tab becomes visible:
//   - maintenance → a full-screen notice replaces the page;
//   - minBuildTime newer than this bundle's NEXT_PUBLIC_BUILD_TIME → a sticky
//     "reload" bar, non-blocking, because the old bundle still works.
// Nothing renders until the first response, so SSR and hydration agree.

export type PlatformStatusPayload = {
  maintenance: boolean;
  message: string;
  minBuildTime: number;
};

export type AppStatusDecision = {
  maintenance: boolean;
  message: string;
  reloadRequired: boolean;
};

/** Pure: what the UI should show for a payload against this bundle's build time. */
export function decideAppStatus(
  payload: PlatformStatusPayload | null | undefined,
  buildTime: number,
): AppStatusDecision {
  if (!payload) return { maintenance: false, message: '', reloadRequired: false };
  return {
    maintenance: payload.maintenance === true,
    message: typeof payload.message === 'string' ? payload.message : '',
    // A bundle with no build time (local dev, tests) is never nagged.
    reloadRequired:
      Number.isFinite(buildTime) && buildTime > 0 && Number(payload.minBuildTime) > buildTime,
  };
}

const POLL_MS = 60_000;
export const VISIBILITY_COOLDOWN_MS = 30_000;

/** Debounces tab-visibility polling so rapid tab switching does not burst /api/platform-status. */
export function shouldCheckOnVisible(lastCheckedAt: number, now: number = Date.now()): boolean {
  return now - lastCheckedAt >= VISIBILITY_COOLDOWN_MS;
}

export function AppStatus({
  buildTime,
  endpoint = '/api/platform-status',
  brand = 'Urban Assist',
}: {
  buildTime: number;
  endpoint?: string;
  brand?: string;
}) {
  const [payload, setPayload] = React.useState<PlatformStatusPayload | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    let lastCheckedAt = 0;
    const check = async () => {
      lastCheckedAt = Date.now();
      try {
        const res = await fetch(endpoint, { cache: 'no-store' });
        if (!res.ok) return;
        const next = (await res.json()) as PlatformStatusPayload;
        if (!cancelled) setPayload(next);
      } catch {
        /* offline or blocked: keep the last known state */
      }
    };
    void check();
    const timer = setInterval(check, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && shouldCheckOnVisible(lastCheckedAt)) {
        void check();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [endpoint]);

  const status = decideAppStatus(payload, buildTime);

  if (status.maintenance) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-status-maintenance-title"
        className="fixed inset-0 z-[100] grid place-items-center bg-bg px-6 text-center"
      >
        <div className="max-w-sm">
          <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
            {brand}
          </p>
          <h1 id="app-status-maintenance-title" className="mt-3 text-title font-extrabold tracking-tight text-ink">
            We&rsquo;ll be right back
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {status.message || 'Scheduled maintenance is in progress. Please check back shortly.'}
          </p>
          <Button type="button" className="mt-6" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (status.reloadRequired) {
    return (
      <div
        role="status"
        className="fixed inset-x-0 bottom-0 z-[90] flex items-center justify-between gap-3 border-t border-hairline bg-ink px-4 py-3 text-bg shadow-card"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        <p className="text-sm font-semibold">A new version of {brand} is available.</p>
        <Button type="button" size="sm" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }

  return null;
}
