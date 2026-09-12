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
    // <section>, not <main>: AppShell already renders the page's one
    // <main id="main-content"> and this boundary mounts inside it.
    <section className="grid min-h-[60vh] place-items-center px-4 py-8">
      <div className="w-full max-w-md">
        <ErrorState
          art
          title="Could not load results"
          description="We hit a problem loading services. Adjust nothing — just retry."
          onRetry={reset}
        />
      </div>
    </section>
  );
}
