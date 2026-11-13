## 2026-11-02T09:21:13Z
Harden the Urban Assist Provider APK (hosted Capacitor 6 shell) so service providers can reliably open jobs, navigate, update booking statuses (arrived/start/complete), attach photos, and collect cash under zero or flapping network conditions, ensuring every action reaches the server exactly once when signal returns and GPS never blocks work.

Integrity mode: development

## Requirements
### R1. Outbox Reliability and Data Loss Prevention (Phase 0)
### R2. Resilient Network Layer and Idempotent Writes (Phase 1)
### R3. Offline Read Capabilities in Hosted Shell (Phase 2)
### R4. Fault-Tolerant Geolocation and Foreground En-Route Tracking (Phase 3)
### R5. Photo Decoupling and Compression (Phase 4)
### R6. Release Guardrails, Bandwidth Budgets, and Observability (Phase 5)
### R7. Architectural & Standing Constraints

## Continuation & Handover Context
Project Orchestrator Gen 2 succeeding ff928ccc-9e91-43ee-bcee-67f1ca13416e.
Working directory: c:\workspace\urban-assist\.agents\teamwork\orchestrator_2\
Original request: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Master Plan & Inventory: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md
Master E2E Suite: c:\workspace\urban-assist\TEST_READY.md (98/98 tests passing)
Status of Prior Milestones:
- Milestone 1 (P0 Outbox Reliability): 100% COMPLETE & PASSED verification gate.
- Milestone 2 (P1a Centralized Network Layer & Connectivity Model): Code implementation drafted in apps/provider.
- Sentinel Conversation ID: c5ad3d62-eb03-4f2d-8cb5-009a6a60eba2
