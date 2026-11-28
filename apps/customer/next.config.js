const path = require('path');
const { withSentryConfig } = require('@sentry/nextjs/config');
const { securityHeaders, noStoreHeaders } = require('../../tooling/security-headers');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // next dev and next build used to share .next; a dev server left the dir in a
  // state that made a later build fail (PageNotFoundError) or ship stale CSS.
  // Dev gets its own dir so the two can never mix. NODE_ENV is set by the CLI
  // before this file loads: dev => 'development', build/start => 'production'.
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
  // Stamped once per build and inlined into the client bundle. <AppStatus />
  // compares it with platform_settings.min_build_time to show the reload bar
  // (PR3). Epoch ms, not a commit SHA: it has to be orderable.
  env: { NEXT_PUBLIC_BUILD_TIME: String(Date.now()) },
  async headers() {
    return [
      { source: '/(.*)', headers: securityHeaders() },
      // API responses are per-user or mutations; never cacheable at the edge
      // (except public non-PII /api/platform-status which sets its own 30s s-maxage).
      { source: '/api/((?!platform-status$).*)', headers: noStoreHeaders() },
    ];
  },
  async redirects() {
    return [
      // Chef service moved when it was renamed Private Chef -> Chef on Demand.
      { source: '/private-chef', destination: '/services/chef-on-demand', permanent: true },
      { source: '/private-chef/:path*', destination: '/services/chef-on-demand', permanent: true },
    ];
  },
  transpilePackages: ['@urban-assist/ui', '@urban-assist/db', '@urban-assist/lib', '@urban-assist/native'],
  // All remote imagery was eliminated: the four "Why Urban Assist" tiles are
  // self-hosted (public/images/why-us), avatars stay raw sized <img> on
  // purpose (unbounded distinct URLs would bill per-transform). So no
  // remotePatterns — webp output for the local art that remains.
  images: { formats: ['image/webp'] },
  // Stable top-level since Next 15 (was experimental.outputFileTracingRoot).
  outputFileTracingRoot: path.join(__dirname, '../..'),
  // instrumentation.ts loads by default on Next 15 — the old
  // experimental.instrumentationHook flag is gone.
  experimental: {
    serverActions: { bodySizeLimit: '5mb' },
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

  // Session Replay is deliberately off (see sentry.client.config.ts), but the
  // SDK still ships its replay machinery unless told to strip it. This tree-
  // shakes replay + debug logging out of the client bundle.
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
    excludeReplayIframe: true,
    excludeReplayShadowDom: true,
    excludeReplayWorker: true,
  },

  // tunnelRoute is deliberately NOT used. It generates a rewrite whose org and project come
  // from the request's own query params, making the origin a free relay into any Sentry
  // tenant and an unmetered sink for our quota. app/api/monitoring/route.ts does the same job
  // with the destination pinned to this deployment's DSN, plus a rate limit.

  // Strip the SDK's own logger statements from production bundles. `disableLogger: true`
  // does the same thing but is deprecated in v10 in favour of this.
  webpack: { treeshake: { removeDebugLogging: true } },
});

// Next 16: Turbopack builds by default, so the browser SDK is initialised from
// instrumentation-client.ts (sentry.client.config.ts is webpack-only and never loads).
// The `eslint` config key was removed with `next lint`; linting is the `lint` script.
