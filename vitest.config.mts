import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// ponytail: one root config for the whole workspace. No per-package configs, no
// coverage thresholds. Scope is deliberately narrow: pure domain logic with real
// branches (pricing, matching scores, status transitions) plus jsdom component
// tests in apps/**/lib/*.test.tsx (tagged with a `// @vitest-environment jsdom`
// docblock). vitest.setup.ts registers @testing-library/react's cleanup — the
// one thing every jsdom component test needs (see the file for why).
export default defineConfig({
  // Component tests render JSX; plugin-react applies the automatic runtime.
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./apps/customer', import.meta.url)),
      // Test-only stub (see test-support/server-only-stub.ts): the real
      // package throws outside React Server Components, including vitest.
      // Next builds resolve the real package and keep the guard.
      'server-only': fileURLToPath(new URL('./test-support/server-only-stub.ts', import.meta.url)),
    },
  },
  test: {
    include: [
      'packages/**/*.test.ts',
      'apps/**/lib/*.test.ts',
      'apps/**/lib/*.test.tsx',
      'apps/**/app/api/**/*.test.ts',
      'apps/**/app/api/**/*.test.tsx',
      'apps/customer/__tests__/**/*.ts',
      'load/**/*.test.ts',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
    },
    setupFiles: ['vitest.setup.ts'],
    environment: 'node',

    // 5s (the default) is too tight for the *.db.test.ts suites: they share one local Postgres
    // and run alongside each other, so a query taking 200ms in isolation can take seconds under
    // load. Headroom only — the flakes that prompted this turned out to be nondeterministic
    // fixture selection (unordered limit(1)) and shared-row contention on
    // profiles.acceptance_rate, both fixed at the source in the suites themselves.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
