# Progress Log - Explorer Survey 1

Last visited: 2026-10-30T11:12:00Z

## Current Status
- Comprehensive survey of `Urban-Company-apk-for-reverse engineering\` completed.
- Top-level files and directories cataloged across base and split APKs.
- Detailed asset inventory performed: `config.json`, Hermes bytecode bundles, `flavours.json`, `cities.json`, fonts, Juspay payment assets.
- Native libraries in `lib/arm64-v8a/` and fallback directories analyzed.
- `AndroidManifest.xml` parsed from AXML and analyzed for package ID, version, permissions, activities, deep links, services, receivers, and content providers.
- Writing final handoff report (`handoff.md`).

## Completed Steps
1. [x] Directory structure inspected: Identified 4 APK files (`base.apk`, `urbanclap.apk`, `split_config.arm64_v8a.apk`, `split_config.xxhdpi.apk`). Verified `urbanclap.apk` is an exact duplicate of `base.apk` via SHA256.
2. [x] Top-level catalog completed: Identified 6 DEX files (53,935 classes), 33.4 MB assets, 11.3 MB resources in `base.apk`; 27 native libraries (39.5 MB) in `split_config.arm64_v8a.apk`.
3. [x] Assets inventory completed: Analyzed `assets/config.json` (12 dynamic routes), `assets/react_native_default.js` (27.5 MB Hermes bytecode v96), `assets/micro_frontends/orion-mf-getting-started/index.android.bundle` (Hermes bytecode v84), `assets/flavours.json` (`urbanCompany` and `yammak`), `assets/cities.json` (63 cities across 6 countries), Gilroy fonts, and Juspay SDK assets.
4. [x] Native libraries analyzed: Mapped React Native/Hermes stack (`libhermes.so`, `libreactnative.so`, `libappmodules.so`, `libreanimated.so`), Agora RTC engine (16.9 MB), Conscrypt TLS, and bspatch.
5. [x] AndroidManifest decoded and analyzed: Decoded binary AXML into XML; cataloged 44 permissions, 100 activities (13 exported), deep link schemes/hosts/paths, 28 services, 31 receivers, and 7 providers.
6. [x] Handoff report prepared in `handoff.md`.
