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
          title="Could not load account"
          description="Your details were not changed by this. Retry to continue where you left off."
          onRetry={reset}
        />
      </div>
    </section>
  );
}
