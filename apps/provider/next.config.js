const path = require('path');
const { withSentryConfig } = require('@sentry/nextjs');
const { securityHeaders, noStoreHeaders } = require('../../tooling/security-headers');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // next dev and next build used to share .next; a dev server left the dir in a
  // state that made a later build fail (PageNotFoundError) or ship stale CSS.
  // Dev gets its own dir so the two can never mix. NODE_ENV is set by the CLI
  // before this file loads: dev => 'development', build/start => 'production'.
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
  async headers() {
    return [
      { source: '/(.*)', headers: securityHeaders() },
      // API responses are per-user or mutations; never cacheable at the edge.
      { source: '/api/(.*)', headers: noStoreHeaders() },
    ];
  },
  transpilePackages: ['@urban-assist/ui', '@urban-assist/db', '@urban-assist/lib'],
  // ponytail: Next 14 still nests this under experimental; top-level key is ignored
  experimental: {
    serverActions: { bodySizeLimit: '10mb' },
    outputFileTracingRoot: path.join(__dirname, '../..'),
    // Required on Next 14 for instrumentation.ts to be loaded at all; stable from Next 15.
    // Without it the server and edge Sentry configs never initialise.
    instrumentationHook: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
};

module.exports = withSentryConfig(nextConfig, {
  // Source-map upload needs an auth token plus org/project. All three are absent in normal
  // development, and the plugin then skips upload rather than failing the build — so a
  // developer without Sentry credentials is unaffected.
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // Keep build output quiet unless something is wrong.
  silent: !process.env.CI,

  // Upload source maps so stack traces are readable, then delete them from the deployed
  // bundle: leaving them served would hand the whole client source to anyone.
  widenClientFileUpload: true,
  sourcemaps: { deleteSourcemapsAfterUpload: true },

  // tunnelRoute is deliberately NOT used. It generates a rewrite whose org and project come
  // from the request's own query params, making the origin a free relay into any Sentry
  // tenant and an unmetered sink for our quota. app/api/monitoring/route.ts does the same job
  // with the destination pinned to this deployment's DSN, plus a rate limit.

  // Strip the SDK's own logger statements from production bundles. `disableLogger: true`
  // does the same thing but is deprecated in v10 in favour of this.
  webpack: { treeshake: { removeDebugLogging: true } },
});

// Expected build warning: the SDK suggests moving sentry.client.config.ts to
// instrumentation-client.ts. That file convention needs Next 15.3+; this app is on Next 14,
// where it would simply never be loaded. The warning's actual caveat is Turbopack, which we
// do not use. Revisit when upgrading Next.
