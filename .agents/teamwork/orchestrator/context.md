# Reverse Engineering Context & References

## Target Artifacts
- APK directory: `c:\workspace\urban-assist\Urban-Company-apk-for-reverse engineering\`
- Package name: `com.urbanclap.urbanclap`
- Output directory: `c:\workspace\urban-assist\docs\reverse-engineering\`

## Key Requirements & Scope
- **R1: Extraction Documentation & Deliverable Structure**: Store all output under `docs/reverse-engineering/`. Strict ban on writing application features in `src/` or `urban-assist` app packages.
- **R2: Service Taxonomy, Category Hierarchies & Catalogue Schemas**: Extract taxonomy, pricing structures, category models, catalogue schemas into markdown & JSON/TypeScript definitions.
- **R3: Checkout Flow, Booking State Machine & Scheduling**: Analyze `com.urbanclap.checkoutcart`, state transitions, sticky bar, market listing, validation rules.
- **R4: Micro-Frontend, React Native & Binary Analysis with REA**: Analyze `assets/micro_frontends/orion-mf-...`, `libhermes.so`, Hermes bytecode, route configurations, AST metadata, string recovery. Use REA tools deeply.
- **R5: API Contracts & GraphQL Query Shapes**: Analyze `assets/config.json`, network routing definitions, GraphQL queries/mutations, REST endpoints, and payload structures.

## Working Directories for Agents
- Orchestrator: `.agents/teamwork/orchestrator/`
- Explorers: `.agents/teamwork/explorer_survey_1/`, `.agents/teamwork/explorer_survey_2/`, `.agents/teamwork/explorer_survey_3/`
- Workers: `.agents/teamwork/worker_taxonomy/`, `.agents/teamwork/worker_checkout/`, `.agents/teamwork/worker_bundles/`, `.agents/teamwork/worker_api/`
- Reviewers: `.agents/teamwork/reviewer_1/`, `.agents/teamwork/reviewer_2/`
- Challengers: `.agents/teamwork/challenger_1/`, `.agents/teamwork/challenger_2/`
- Auditor: `.agents/teamwork/auditor_1/`

