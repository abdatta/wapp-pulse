# Phase 08: Read-Only Real WhatsApp Connector Pilot

## Phase Goal

Allow carefully controlled testing with a real WhatsApp account through a read-only connector adapter while preserving the internal schema boundary, privacy controls, and no-outbound-automation rule.

## Why This Phase Exists

After privacy controls and identity handling exist, the next useful step is to validate whether real inbound WhatsApp events can be mapped into the same internal event schema used by synthetic fixtures and mock connector evals. This phase is a pilot, not a broad production integration.

## Implementation Tasks

- Add a connector adapter package boundary that is separate from core intelligence logic.
- Add adapter contract tests using recorded/synthetic whatsmeow/wacli-style raw inbound event fixtures.
- Map real or real-shaped inbound events into `InternalMessageEvent`.
- Map contact display names, group names, group participant names, sender metadata, timestamps, edits, deletes, duplicates, and reconnection replay behavior into internal schema fields.
- Ensure real connector defaults to manual include mode from Phase 07.
- Add a local connector setup/teardown flow with explicit read-only warnings.
- Add a connector capability manifest that declares inbound-only support and no send capabilities.
- Add local session/credential boundary docs and ensure secrets are redacted from logs/reports.
- Add optional manual smoke-test instructions for live account testing.
- Keep synthetic/mock evals as the required CI path; live account smoke tests must be optional and local.

## Out of Scope

- Sending messages.
- Auto-reply.
- Bulk messaging.
- Contact scraping.
- Group member harvesting.
- Importing an address book.
- Cloud sync.
- Making live connector tests mandatory in CI.

## Phase-Specific Evals

- Adapter contract evals for real-shaped inbound messages.
- Group message mapping evals with group name, sender display name, participant id, and message attribution.
- Identity mapping evals proving contact and group names reach thread stakeholder sections without exposing private excluded chats.
- Reconnection/duplicate evals proving idempotency against live-shaped replay.
- Edit/delete mapping evals.
- Connector capability audit proving no outbound APIs are exposed.
- Secret/session redaction evals for logs, reports, and errors.

## Incremental Evals That Test This Phase With Previous Phases

- Phase 00-07 cumulative evals must still pass.
- Real-shaped adapter fixtures must flow through ingestion, storage, search, threading, scoring, stakeholder display, AI-query, and dashboard APIs.
- Private manual-exclude defaults from Phase 07 must block indexing/scoring/query/display for new live chats until included.
- Cumulative evals must run without live WhatsApp access.

## Deterministic Tests Required

- Adapter mapping unit tests.
- Connector manifest tests.
- No-outbound API/source audit tests.
- Contract tests for direct chats, group chats, renamed contacts, unknown display names, edited/deleted messages, duplicate messages, delayed events, and reconnect replay.
- Integration tests from adapter fixture to dashboard stakeholder view.
- Privacy tests for session material, phone-like ids, private names, and private group names.

## AI-Based Evals Required

Run existing AI-query evals against real-shaped fixtures. Add AI eval cases only if real-shaped data changes generated answer behavior, name citation quality, or stakeholder explanation quality.

## Quality Threshold

- Core intelligence logic imports no live connector package.
- Connector exposes no outbound messaging, auto-reply, scraping, or harvesting APIs.
- Adapter mapping passes contract tests for direct and group messages.
- Names and group names appear in visible surfaces when allowed; numbers are hidden or redacted where display names exist.
- New live chats default to not indexed, not scored, not queried, and not displayed in intelligence surfaces until included.
- All synthetic/mock cumulative evals remain green.

## Verification Commands

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:phase08
npm run eval:ai
npm run eval:cumulative
```

Optional local-only command, once implemented:

```bash
npm run connector:smoke
```

## Expected Failure Modes

- Live-shaped group messages lose sender attribution.
- Contact names are missing, stale, duplicated, or replaced by phone numbers.
- Group names leak from excluded groups.
- Connector package accidentally exposes send methods.
- Session/auth material appears in logs or eval reports.
- Live connector changes event order and breaks thread assumptions.
- Manual inclusion defaults are bypassed for newly seen chats.

## Done Criteria

- Real-shaped adapter fixtures pass end to end through existing intelligence surfaces.
- Optional live smoke-test path is documented and explicitly read-only.
- No live connector code leaks into core intelligence modules.
- Cumulative evals pass without live account access.

