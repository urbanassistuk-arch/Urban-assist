import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// vitest runs without `globals: true`, so @testing-library/react's automatic
// cleanup never registers — it looks for a *global* afterEach and silently
// skips when it's missing. Without explicit cleanup, components from one test
// stay mounted and their stale DOM (skeletons, empty states, message threads)
// pollutes the queries of later tests in the same file.
//
// Registered here via setupFiles so every jsdom component test gets isolated
// DOM for free. Node-environment tests are unaffected: with nothing mounted,
// cleanup() is a no-op.
afterEach(() => {
  cleanup();
});
