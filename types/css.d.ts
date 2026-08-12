// TypeScript 7 reports TS2882 ("Cannot find module or type declarations for side-effect import")
// for `import './globals.css'`, which every app's root layout does. TS 5.x accepted an
// unresolvable side-effect import silently; 7 does not, and Next 14 ships no `*.css` declaration
// of its own — nothing in node_modules/next declares it, so there is nothing to inherit.
//
// Shared rather than duplicated three times: the three app tsconfigs pull this in via `include`.
// Side-effect only, so no exported shape is needed — the apps import CSS for its effect, never
// for a value. Add a `*.module.css` declaration here if CSS Modules ever arrive.
declare module '*.css';
