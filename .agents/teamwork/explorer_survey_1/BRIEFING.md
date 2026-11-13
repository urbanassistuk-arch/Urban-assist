# BRIEFING — 2026-10-30T11:13:00Z

## Mission
Comprehensive survey and structural inventory of the Urban Company Android app package in Urban-Company-apk-for-reverse engineering.

## 🔒 My Identity
- Archetype: explorer
- Roles: survey, reverse-engineering inspection, technical synthesis
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_survey_1\
- Original parent: e25da5e3-67f4-4ef8-95ed-a40a9a745781
- Milestone: APK Package Survey & Manifest/Asset Inspection

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Do NOT write or modify application code
- Output report in .agents/teamwork/explorer_survey_1/handoff.md following 5-component format

## Current Parent
- Conversation ID: e25da5e3-67f4-4ef8-95ed-a40a9a745781
- Updated: 2026-10-30T11:13:00Z

## Investigation State
- **Explored paths**:
  - `c:\workspace\urban-assist\Urban-Company-apk-for-reverse engineering\`: `base.apk`, `urbanclap.apk`, `split_config.arm64_v8a.apk`, `split_config.xxhdpi.apk`
  - `AndroidManifest.xml` decoded from AXML
  - `assets/` (all 96 files including `config.json`, `flavours.json`, `cities.json`, `react_native_default.js`, `micro_frontends/`)
  - `lib/arm64-v8a/` (all 27 native libraries)
  - `classes.dex` through `classes6.dex` (53,935 classes across 6 DEX files)
- **Key findings**:
  - Split APK bundle setup: `urbanclap.apk` is an exact duplicate of `base.apk` (SHA256 identical). `split_config.arm64_v8a.apk` houses all native binaries.
  - Primary application bundle is Hermes bytecode (`assets/react_native_default.js`, 27.5 MB, HBC v96).
  - Micro-frontend bundle is `assets/micro_frontends/orion-mf-getting-started/index.android.bundle` (Hermes bytecode v84).
  - Dynamic route configuration table found in `assets/config.json` with 12 root route definitions.
  - White-label configuration in `assets/flavours.json` (`urbanCompany` and `yammak`).
  - Offline city database in `assets/cities.json` with 63 cities across 6 countries (India, UAE, KSA, Singapore, Australia, US).
  - Native architecture arm64-v8a with 27 libraries including Hermes, React Native TurboModules, Agora RTC (16.9 MB), Conscrypt TLS, and bspatch.
  - App manifest specifies version `7.6.90` (code `729`), min SDK 24, compile SDK 35, target SDK 36, 44 permissions, 100 activities (13 exported), and deep links covering services and smart appliances.
- **Unexplored areas**:
  - Bytecode disassembly of Hermes bundles (HBC v84 and v96)
  - Decompilation of Java/Kotlin DEX bytecode (checkoutcart, orion runtime, kryonet)
  - Extraction of GraphQL query shapes and API endpoints from Hermes strings and DEX string pools

## Key Decisions Made
- Executed non-destructive binary parsing via Python in agent working directory without touching application codebase
- Built standalone AXML decoder to extract complete human-readable `AndroidManifest.xml`
- Unpacked Hermes bytecode headers to identify specific HBC versions (84 and 96) for downstream reverse engineering tools

## Artifact Index
- `DISPATCH.md` — Dispatch log
- `BRIEFING.md` — Persistent working memory
- `progress.md` — Heartbeat and step progress
- `survey_helper.py` — APK cataloging and asset inspection script
- `axml_parser.py` — Pure-Python Android binary XML decoder
- `analyze_manifest.py` — Manifest components and deep links analyzer
- `decompiled_manifest.xml` — Decoded Android manifest XML (65.5 KB)
- `handoff.md` — Comprehensive survey report
