# Reverse Engineering Execution Plan: Urban Company APK

## Objectives
Execute deep reverse engineering of `com.urbanclap.urbanclap` APK located in `Urban-Company-apk-for-reverse engineering/` to produce comprehensive technical architecture documentation, state machine models, and schemas in `docs/reverse-engineering/` without implementing application features.

## Step 1: Initial Survey (Phase 0)
- Dispatch 3 Explorers in parallel:
  - **Explorer 1 (APK Layout & Micro-Frontend Inventory)**: Inspect folder structure in `Urban-Company-apk-for-reverse engineering/`, catalog APK contents, `AndroidManifest.xml`, `assets/`, `assets/config.json`, `assets/micro_frontends/`, and native libraries (`libhermes.so`, etc.).
  - **Explorer 2 (Decompiled Code & Checkout Architecture)**: Inspect decompiled Java/Kotlin classes, specifically `com.urbanclap.checkoutcart`, booking models, cart managers, scheduling state machines, and pricing logic.
  - **Explorer 3 (Hermes Bytecode, Orion Bundles & Network/GraphQL)**: Inspect Hermes JS bundles, Orion micro-frontends, GraphQL queries, network routing endpoints, and API payload models.
- Output: Structured survey reports from all 3 Explorers.

## Step 2: Synthesis into PROJECT.md (Phase 1)
- Aggregate findings into `PROJECT.md`.
- Establish target document structure under `docs/reverse-engineering/`:
  - `docs/reverse-engineering/overview/` (App architecture, APK layout, technology stack)
  - `docs/reverse-engineering/catalogue-and-taxonomy/` (Taxonomy hierarchy, category models, catalogue schemas)
  - `docs/reverse-engineering/checkout-and-booking/` (Checkout state machine, cart flow, scheduling models, pricing rules)
  - `docs/reverse-engineering/micro-frontends-and-bundles/` (Hermes & Orion analysis, route manifests, REA findings)
  - `docs/reverse-engineering/api-contracts-and-network/` (Network routing, REST endpoints, GraphQL schemas, payload typings)

## Step 3: Deep Extraction & Documentation Dispatch (Phase 2)
- Dispatch Workers to write structured technical documentation and type-checked schemas:
  - Worker 1: Extract & document Service Taxonomy & Catalogue Schemas (R2) with JSON/TypeScript schemas.
  - Worker 2: Decompile, model & document Checkout Flow, Booking State Machine & Scheduling (R3).
  - Worker 3: Perform deep REA analysis on Hermes bytecode, Orion micro-frontend bundles, and route manifests (R4).
  - Worker 4: Extract and document API contracts, network configuration, and GraphQL queries/mutations (R5).

## Step 4: Review & Adversarial Verification (Phase 3)
- Dispatch Reviewers to evaluate documentation depth, technical accuracy, and adherence to R1-R5.
- Dispatch Challengers to validate schema syntax (JSON validity, TS compile checks, GraphQL validity).
- Dispatch Forensic Auditor for integrity verification (zero dummy code, authentic extraction proof).

## Step 5: Final Aggregation & Reporting (Phase 4)
- Gate evaluation: Require APPROVE from reviewers, clean Challenger validation, and CLEAN audit verdict.
- Compile comprehensive completion report.
- Report completion to Sentinel via `send_message`.

