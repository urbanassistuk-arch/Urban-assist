## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

## Reverse-Engineered Urban Company Architecture
Authoritative architectural blueprints and data contracts extracted from Urban Company (`com.urbanclap.urbanclap`) are in `docs/reverse-engineering/`:
- **Master Index**: `docs/reverse-engineering/README.md`
- **Catalogue & Pricing**: `docs/reverse-engineering/catalogue-and-taxonomy/` (`catalogue-types.ts`, `catalogue-schema.json`, `taxonomy-hierarchy.md`)
- **Cart & Booking FSM**: `docs/reverse-engineering/checkout-and-booking/` (`cart-state-machine.md`, `booking-lifecycle-state-machine.md`, `cart-persistence-sqlite-schema.sql`)
- **API Contracts & SDUI**: `docs/reverse-engineering/api-contracts-and-network/` (`extracted-endpoints.json`, `sdui-page-loader-contracts.md`, `api-payload-types.ts`)
- **Runtime & Micro-Frontends**: `docs/reverse-engineering/micro-frontends-and-bundles/` (`hermes-bytecode-and-bundle-analysis.md`, `orion-micro-frontend-engine.md`)
