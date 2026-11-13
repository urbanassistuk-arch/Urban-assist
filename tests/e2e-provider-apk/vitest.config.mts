import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: /^@\//,
        replacement: '@/',
        customResolver(source, importer) {
          const app =
            importer?.replace(/\\/g, '/').match(/\/apps\/(admin|provider|customer)\//)?.[1] ?? 'provider';
          const root = fileURLToPath(new URL(`../../apps/${app}/`, import.meta.url));
          return this.resolve(source.replace(/^@\//, root), importer, { skipSelf: true });
        },
      },
      {
        find: 'server-only',
        replacement: fileURLToPath(new URL('../../test-support/server-only-stub.ts', import.meta.url)),
      },
    ],
  },
  test: {
    include: ['tests/e2e-provider-apk/**/*.spec.ts', 'tests/e2e-provider-apk/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
  },
});
