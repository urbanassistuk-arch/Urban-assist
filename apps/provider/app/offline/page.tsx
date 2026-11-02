import { OfflineActions } from './offline-actions';

export const metadata = { title: "You're offline" };

// Static navigation fallback the service worker serves when the network is
// down. No data, no auth — it must render from cache alone.
export default function OfflinePage() {
  return (
    <main className="grid min-h-[60vh] place-items-center px-6 py-16 text-center">
      <div className="max-w-sm">
        <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
          No connection
        </p>
        <h1 className="mt-3 text-title font-extrabold tracking-tight text-ink">You&rsquo;re offline</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Check your connection and try again. Job updates saved on this device are sent when
          you reconnect. If an update can&rsquo;t be saved, the job screen says so instead of
          pretending it worked.
        </p>
        <OfflineActions />
      </div>
    </main>
  );
}
