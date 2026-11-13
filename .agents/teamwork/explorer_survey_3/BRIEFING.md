# BRIEFING — 2026-10-30T11:52:00Z

## Mission
Comprehensive survey of Hermes bytecode bundles, Orion micro-frontends, network routing configurations, and API/GraphQL schemas in Urban Company APK assets.

## 🔒 My Identity
- Archetype: explorer
- Roles: reverse engineering, bundle analysis, network and schema survey
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_survey_3\
- Original parent: e25da5e3-67f4-4ef8-95ed-a40a9a745781
- Milestone: survey

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Do NOT write or modify application code
- Write working notes in c:\workspace\urban-assist\.agents\teamwork\explorer_survey_3\progress.md
- Deliver final report in c:\workspace\urban-assist\.agents\teamwork\explorer_survey_3\handoff.md
- Report back via send_message to orchestrator

## Current Parent
- Conversation ID: e25da5e3-67f4-4ef8-95ed-a40a9a745781
- Updated: 2026-10-30T11:52:00Z

## Investigation State
- **Explored paths**:
  - `Urban-Company-apk-for-reverse engineering\base.apk`
  - `Urban-Company-apk-for-reverse engineering\split_config.arm64_v8a.apk`
  - `assets/config.json`, `assets/flavours.json`, `assets/cities.json`, `assets/juspay/...`
  - `assets/micro_frontends/orion-mf-getting-started/index.android.bundle`
  - `assets/react_native_default.js`
  - `classes.dex` through `classes6.dex`
- **Key findings**:
  - `orion-mf-getting-started/index.android.bundle` is Hermes Bytecode v84 (2,347 bytes, 7 functions, 47 strings).
  - `react_native_default.js` is Hermes Bytecode v96 (27,487,063 bytes, 69,934 functions, 41,872 identifiers, 72,714 strings, 853 overflow strings, string storage 2,562,942 bytes).
  - Orion micro-frontends dynamically download and execute bundles via `__loadBundleAsync(jsbundleUrl, bundleVersion)` and coordinate events via `MicroFrontendEventBus`.
  - Architecture does NOT use GraphQL (0 occurrences across all 73,567 bundle strings and 6 DEX files).
  - Architecture is 100% REST Gateway RPC (`/v2/growth`, `/v2/marketplace`, `/v2/monet`, `/v2/delivery`, `/v2/supply`, `/v2/appliance-gateway`, `/v2/communication-gateway`, `/v2/help-recovery`, `/v2/platform-gateway`) backed by `PostOfficeClient` over Volley and React Native `Datastore` + `Nebula` server-driven UI widgets.
  - 771 multi-segment API endpoints catalogued and classified across domains.
- **Unexplored areas**:
  - Server-side response payload validation against live network traffic (requires active device instrumentation).

## Key Decisions Made
- Extracted and decoded all 73,567 Hermes Bytecode strings by implementing an in-memory bitfield decoder for SmallStringTableEntry and OverflowStringTableEntry.
- Verified absence of GraphQL across both client JS bundle and DEX bytecode.

## Artifact Index
- c:\workspace\urban-assist\.agents\teamwork\explorer_survey_3\DISPATCH.md — Incoming task dispatch record
- c:\workspace\urban-assist\.agents\teamwork\explorer_survey_3\progress.md — Progress heartbeat and interim observations
- c:\workspace\urban-assist\.agents\teamwork\explorer_survey_3\handoff.md — Final handoff report
- c:\workspace\urban-assist\scratch\deep_hbc_analysis.json — Full Hermes string and endpoint analysis dump
- c:\workspace\urban-assist\scratch\api_candidates.json — Grouped API endpoint taxonomy
- c:\workspace\urban-assist\scratch\all_endpoints_utf8.txt — Full listing of 593 primary service endpoints
