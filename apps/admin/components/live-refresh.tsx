'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

// "Live" dashboard the lazy way (PR12, decision D3): re-render the server page
// every 30 s while the tab is visible. No Supabase realtime — bookings are not
// in the publication and admin reads are service-role, server-side.
export function LiveRefresh({ intervalMs = 30_000 }: { intervalMs?: number }) {
  const router = useRouter();
  const [refreshedAt, setRefreshedAt] = React.useState<Date | null>(null);

  React.useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      router.refresh();
      setRefreshedAt(new Date());
    };
    const timer = setInterval(tick, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [router, intervalMs]);

  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted" aria-live="polite">
      <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />
      Live
      {refreshedAt ? ` · refreshed ${refreshedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}
    </span>
  );
}
