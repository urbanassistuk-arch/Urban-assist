# PostHog Self-driving setup report

## Summary

PostHog Self-driving is configured with Session Replay, Error Tracking, and Support enabled; health, error, and support signal sources are active. Two Replay Vision monitors now feed booking-flow findings into the inbox. Findings will start appearing in the [Self-driving inbox](https://eu.posthog.com/project/298429/inbox) within about 30 minutes as scouts run and recordings arrive.

## AI data processing

Approved by the wizard gate before this setup ran.

## GitHub

The PostHog GitHub App was already connected before this run. The GitHub warehouse source for `urbanassistuk-arch/Urban-assist` is connected and syncing; GitHub Issues was not selected as a Self-driving responder.

## Products enabled

| Product | Result | Notes |
|---|---|---|
| Session Replay | already enabled | Web `posthog.init` configuration was checked in customer, provider, and admin apps; it does not disable recording. |
| Error Tracking | enabled | Web `posthog.init` enables exception capture and does not disable it. |
| Support | enabled | Connect an inbound email, inbox, or Slack channel in PostHog before support tickets can arrive. |

## Signal sources

| Signal source | Action | Notes |
|---|---|---|
| `health_checks` / `health_issue` | enabled | Health and instrumentation issues can reach the inbox. |
| `error_tracking` / `issue_created` | enabled | New error issues can reach the inbox. |
| `error_tracking` / `issue_reopened` | enabled | Reopened error issues can reach the inbox. |
| `error_tracking` / `issue_spiking` | enabled | Spiking error issues can reach the inbox. |
| `conversations` / `ticket` | enabled | Dormant until an inbound Support channel is connected. |
| `signals_scout` / `cross_source_issue` | skipped | Enabled by default; no opt-out row was created. |
| `session_replay` / `session_analysis_cluster` | skipped | Retired route; Replay Vision scanners own replay coverage. |
| Connected-tool sources | skipped | No connected tool was selected in this run. |

## Connected tools

| Tool | Status |
|---|---|
| GitHub Issues | not used — the GitHub App and warehouse source remain connected, but its Self-driving responder was not selected. |
| Linear, Jira, Sentry, Zendesk, and other catalog tools | not used — none were selected. |

## Scout troop

**Active (5):** `general`, `product-analytics`, `web-analytics`, `revenue-analytics`, and `data-warehouse`.

| Scout | Why it is active |
|---|---|
| `signals-scout-general` | Watches cross-product patterns and otherwise-unowned surfaces. |
| `signals-scout-product-analytics` | Watches saved product-flow, retention, and engagement regressions. |
| `signals-scout-web-analytics` | Watches traffic, attribution, landing-page, and 404 health. |
| `signals-scout-revenue-analytics` | Watches payment/revenue capture and configuration health. |
| `signals-scout-data-warehouse` | Watches the active GitHub and Supabase imports for failures, staleness, and volume cliffs. |

**Disabled (23):**

| Scout | Why it is disabled |
|---|---|
| `signals-scout-ai-observability` | No AI/LLM telemetry evidence. |
| `signals-scout-anomaly-detection` | No established dashboard/insight inventory was available to prioritize. |
| `signals-scout-apm` | No APM/OpenTelemetry evidence. |
| `signals-scout-conversations` | Support has no inbound channel yet. |
| `signals-scout-csp-violations` | No CSP reporting evidence. |
| `signals-scout-customer-analytics` | No account-analytics evidence. |
| `signals-scout-data-pipelines` | No CDP or export pipeline evidence. |
| `signals-scout-error-tracking` | Covered by the native Error Tracking responder. |
| `signals-scout-experiments` | No active experiment evidence. |
| `signals-scout-feature-flags` | No active feature-flag evidence. |
| `signals-scout-inbox-validation` | Held off on this fresh inbox setup until there are resolved reports to validate. |
| `signals-scout-insight-alerts` | No configured insight-alert evidence. |
| `signals-scout-logs` | No PostHog Logs evidence. |
| `signals-scout-mcp-tool-calls` | Not relevant to this product surface. |
| `signals-scout-observability-gaps` | Kept off to reserve focused capacity for the core product surfaces. |
| `signals-scout-pr-follow-up` | No need established for PR outcome monitoring. |
| `signals-scout-replay-vision` | Replay scanners were just created; this trend layer can be enabled after observations accumulate. |
| `signals-scout-session-replay` | Covered by the Replay Vision scanners below. |
| `signals-scout-skills-store` | No project skill-store surface to monitor. |
| `signals-scout-surveys` | No active survey evidence. |
| `signals-scout-tasks` | No PostHog Tasks usage evidence. |
| `signals-scout-web-vitals` | No web-vitals surface was confirmed. |
| `signals-scout-workflows` | No workflow usage evidence. |

The enforced scout budget is **100 runs/day**; **0** have run today and **100** remain. Announcement: “Scouts are in early access. Each project gets up to 100 scout runs a day. Contact team-self-driving@posthog.com if you need more.”

## Custom scouts

No custom scouts were created. Two proposals were shown and declined through the explicit “None — keep the built-in troop” selection:

- **Booking handoffs:** would have watched customer-to-provider booking progression for stalled transitions; its discriminator was ongoing booking activity alongside an unusually old or missing next-stage handoff. The generic data-warehouse scout covers import health, not this marketplace workflow.
- **Payment and payout reconciliation:** would have watched completed bookings for sustained missing, delayed, or inconsistent settlement records; its discriminator was a rising reconciliation-gap rate after allowing for ordinary settlement delay. The revenue scout covers capture/configuration health, not marketplace operational settlement.

Error bursts and replay analysis were ruled out as custom coverage because their native responder and Replay Vision routes already own them. If a future custom scout becomes noisy, set `emit: false` on its scout config in PostHog to change it to dry-run.

## Replay Vision scanners

A scanner is an LLM that watches individual session recordings on a schedule and pushes qualifying findings to the inbox. These are the only items in this setup that consume Replay Vision quota; each finding arrives at half weight and needs corroboration before it is promoted into a report.

| Scanner | Status | Scope | Sampling | Estimate |
|---|---|---|---|---|
| **Booking flow breakage** | created | URLs containing `/book`, the customer booking and payment completion flow | 50% | 0 matching sessions and 0 credits/month over the recent 7-day estimate window |
| **Booking journey frustration** | created | Sessions with `$rageclick` only; intentionally has no URL filter | 100% | 0 matching sessions and 0 credits/month over the recent 7-day estimate window |

The breakage monitor scopes `/book` because the customer app exposes the booking flow there; it watches visible service/provider loading, form progression, payment confirmation, and booking confirmation failures. The frustration monitor independently watches repeated, visibly stuck behavior across the product. Session Replay is on, but no matching recordings were observed in the estimate window; both scanners are armed and will start working when qualifying recordings arrive. Replay Vision has 2,500 credits remaining in the current period and is not exhausted.

## Follow-ups

- [ ] Connect an inbound Support channel (email, inbox, or Slack) in PostHog so the enabled Support responder can receive tickets.
- [ ] Review the first Replay Vision observations and rate useful or unhelpful results from the scanner pages to improve their prompts over time.
- [ ] Enable additional scouts later only when their matching product surface becomes actively used.

## What happens next

The scout coordinator picks up fresh configurations within about 30 minutes. Active scouts draw from the daily run budget, and corroborated findings cluster into reports in the [Self-driving inbox](https://eu.posthog.com/project/298429/inbox), where immediately actionable items can begin coding tasks.

## Files modified or created

- Created `posthog-self-driving-report.md`.
- No application source files were modified.
