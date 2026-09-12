'use client';
// An error boundary, not an empty state: a failed load must never be presented
// as "there is nothing here".
import * as React from 'react';
import * as Sentry from '@sentry/nextjs';
import { ErrorState } from '@urban-assist/ui';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    // <section>, not <main>: AppShell already renders <main id="main-content">.
    <section className="grid min-h-[60vh] place-items-center px-4 py-8">
      <div className="w-full max-w-md">
        <ErrorState
          art
          title="Could not load your bookings"
          description="Your booking records are safe — we just could not reach them. Check your connection and retry."
          onRetry={reset}
        />
      </div>
    </section>
  );
}
