// Test-only stub for the `server-only` package (see vitest.config.mts alias).
// The real package throws on import outside React Server Components, which
// includes the vitest process. Server modules under test are exercised for
// their logic, never bundled for the browser. Next builds resolve the real
// package and keep the client-import protection.
export {};
