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

// jsdom has no matchMedia. Components that branch on a breakpoint (the
// messages takeover, the overlay sheet) call it on mount; without a stub the
// whole render throws. Default: no media query matches (desktop, no reduced
// motion), which is the layout the existing component tests were written for.
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}
