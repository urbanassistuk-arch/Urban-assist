// Loads the runtime-appropriate Sentry config (the instrumentation hook is stable since
// Next 15; the browser side lives in instrumentation-client.ts).
//
// onRequestError is what makes Server Action bodies visible: withSentryConfig's build-time
// wrapping covers route handlers, pages and layouts, but a throw inside a `'use server'`
// action only reaches Sentry through this hook. Every admin mutation is a Server Action.
import * as Sentry from '@sentry/nextjs';

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config');
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config');
  }
}

export const onRequestError = Sentry.captureRequestError;
