# Implementation Plan

The completed MVP was built in seven phases. Phase 00 established the evaluation foundation first. Phases 01-06 added product capability while preserving cumulative evals.

The next product arc should use the minimum useful number of new phases:

- Phase 07: Privacy controls, identity, and thread stakeholders.
- Phase 08: Read-only real WhatsApp connector pilot.
- Phase 09: Intelligence quality for threading, categories, search, and retrieval.

This ordering is intentional: privacy and identity controls come before real account testing, and intelligence quality improvements come after real or real-shaped data can be handled safely.

Workflow for every phase:

1. Build or update evals for the phase first.
2. Implement the phase.
3. Run phase-specific evals.
4. Run cumulative evals covering all completed phases.
5. Run AI-based evals when the phase includes AI-generated or subjective outputs.
6. Inspect failures.
7. Improve the implementation.
8. Re-run evals.
9. Continue until the phase passes its quality threshold.
10. Proceed only after the quality gate passes.

## Phase 00: Evaluation Foundation and Mock Connector Harness

### Goal

Create the reusable eval foundation before product features are built.

### Scope

- Mock WhatsApp/whatsmeow-style event source.
- Synthetic scenario fixtures.
- Scenario replay utilities.
- Eval runner structure.
- Golden dataset conventions.
- Deterministic test conventions.
- AI-eval conventions for future model-generated outputs.
- Baseline reporting format for phase-specific and cumulative evals.

### Out of Scope

- Production dashboard.
- Real WhatsApp connectivity.
- Threading, scoring, or AI-query product behavior beyond fixture expectations.
- Outbound messaging or automation.

### Main Files Likely to Change

- `package.json`
- `tsconfig.json`
- `src/connectors/*`
- `src/events/*`
- `evals/*`
- `fixtures/*`
- `tests/*`
- `docs/*`

### Acceptance Criteria

- A deterministic mock connector can emit WhatsApp-like inbound events.
- Synthetic fixtures cover direct chats, group chats, noisy chats, duplicates, delayed events, malformed events, edits, deletes, and replay behavior.
- Eval runner can execute a scenario and write a redacted report.
- Golden dataset conventions are documented and enforced by tests.
- No product intelligence feature is required to pass Phase 00.

### Verification Commands

```bash
npm install
npm run typecheck
npm test
npm run eval:phase00
npm run eval:cumulative
```

### Quality Threshold

- 100% schema validation tests pass.
- 100% deterministic replay tests pass.
- Eval reports are reproducible with frozen time and seeded randomness.
- No logs or reports expose configured secrets or private excluded message content.

## Phase 01: Foundation, Schema, Replay, Storage, and Basic Search

### Goal

Ingest normalized events into local storage and make messages searchable.

### Scope

- Internal event schema.
- Event normalization and validation.
- Local SQLite storage.
- Idempotent ingestion.
- Message state projection.
- Basic full-text and metadata search.
- Private-chat exclusion in storage-derived indexes.

### Out of Scope

- Thread classification.
- Attention scoring.
- AI-query.
- Production real connector.

### Main Files Likely to Change

- `src/events/*`
- `src/storage/*`
- `src/search/*`
- `src/replay/*`
- `tests/storage/*`
- `tests/search/*`
- `evals/phase01/*`

### Acceptance Criteria

- Synthetic and mock events ingest through the same internal schema.
- Duplicate events do not duplicate messages.
- Malformed events are rejected or quarantined safely.
- Search returns expected messages and excludes private chats.
- Replay can rebuild local state from fixtures.

### Verification Commands

```bash
npm run typecheck
npm test
npm run eval:phase01
npm run eval:cumulative
```

### Quality Threshold

- 100% deterministic tests pass.
- Search precision and recall meet golden fixture thresholds.
- Private excluded chats appear in no search index or result.

## Phase 02: Live Thread Classification and Evolving Thread State

### Goal

Group messages into evolving threads with explainable deterministic behavior.

### Scope

- Thread model.
- Message-to-thread assignment.
- Thread state updates on create/edit/delete.
- Deterministic heuristics for temporal, reply, sender, and keyword continuity.
- Thread search filters.

### Out of Scope

- AI summaries.
- Attention queue.
- Real connector.

### Main Files Likely to Change

- `src/threads/*`
- `src/storage/*`
- `src/search/*`
- `tests/threads/*`
- `evals/phase02/*`

### Acceptance Criteria

- Related messages are grouped into expected threads in golden scenarios.
- Unrelated noisy or promotional messages are not merged into high-value threads.
- Edits, deletes, delayed events, and duplicates preserve thread consistency.
- Phase 01 ingestion, storage, replay, and search evals still pass.

### Verification Commands

```bash
npm run typecheck
npm test
npm run eval:phase02
npm run eval:cumulative
```

### Quality Threshold

- Thread assignment meets golden precision/recall thresholds.
- No regression in Phase 00 or Phase 01 cumulative evals.
- Every thread assignment has a reason code or rationale.

## Phase 03: Importance, Urgency, and Attention Queue

### Goal

Score messages and threads and surface an explainable attention queue.

### Scope

- Deterministic scoring engine.
- Importance, urgency, confidence, and reason codes.
- Attention queue.
- Alert thresholds.
- Noise suppression for promotional chats.
- Staleness and urgency decay so old urgent messages do not stay permanently pinned.
- Score updates when thread state changes.

### Out of Scope

- AI-generated scoring explanations.
- Dashboard polish beyond APIs or basic views if needed for verification.
- Real connector.

### Main Files Likely to Change

- `src/scoring/*`
- `src/attention/*`
- `src/threads/*`
- `src/storage/*`
- `tests/scoring/*`
- `evals/phase03/*`

### Acceptance Criteria

- Golden urgent messages rank above non-urgent noise.
- Stale urgent messages decay or move down according to deterministic rules.
- Scores include reason codes and confidence.
- Private excluded chats are never scored or alerted.
- Private excluded chats are absent from score rows, attention queue rows, and score reasons.
- Cumulative ingestion, search, and threading evals still pass.

### Verification Commands

```bash
npm run typecheck
npm test
npm run eval:phase03
npm run eval:cumulative
```

### Quality Threshold

- Attention queue recall for golden urgent items meets threshold.
- False-positive rate on noisy promotional scenarios remains below threshold.
- All score outputs are explainable.
- Staleness/decay behavior passes frozen-clock regression tests.
- Zero tolerated leakage from private excluded chats into scores, score explanations, or attention queue output.

## Phase 04: Searchable and AI-Queryable Corpus

### Goal

Add evidence-backed AI-query behavior on top of deterministic retrieval.

### Scope

- Retrieval pipeline.
- Evidence sufficiency checks before generation.
- Citation model.
- Grounded answer generation.
- "Not enough evidence" behavior.
- Redaction before retrieval output, prompt construction, model calls, logs, reports, and returned AI-query payloads.
- AI-eval harness for answer quality and groundedness.

### Out of Scope

- Remote AI by default without explicit configuration.
- Uncited speculative answers.
- Auto-reply.

### Main Files Likely to Change

- `src/query/*`
- `src/search/*`
- `src/privacy/*`
- `evals/phase04/*`
- `tests/query/*`
- `docs/ai-query.md`

### Acceptance Criteria

- Queries retrieve relevant evidence from local messages.
- Retrieved evidence must be sufficient for the requested claim, not merely topically related.
- Answers cite supporting messages.
- Unsupported questions return "not enough evidence".
- Private excluded chats and secrets are omitted from prompts and outputs.
- AI-based evals run with a stable rubric.

### Verification Commands

```bash
npm run typecheck
npm test
npm run eval:phase04
npm run eval:ai
npm run eval:cumulative
```

### Quality Threshold

- Deterministic retrieval tests pass.
- Evidence sufficiency tests pass before answer generation is allowed.
- AI groundedness and usefulness meet rubric thresholds.
- Zero tolerated leakage from private excluded chats into evidence packs, AI prompts, logs, reports, returned answers, or citations.

## Phase 05: Minimal Local Dashboard

### Goal

Expose the local message intelligence workflow in a minimal usable dashboard.

### Scope

- Local dashboard app.
- Minimal local API layer with privacy-filtered endpoints.
- Message list.
- Thread view.
- Search UI.
- Attention queue.
- Evidence-backed AI-query UI if Phase 04 is enabled.
- Privacy status indicators.

### Out of Scope

- Cloud deployment.
- Complex account system.
- Mobile app.
- Real connector setup UI.

### Main Files Likely to Change

- `src/server/*`
- `src/dashboard/*`
- `src/api/*`
- `tests/e2e/*`
- `evals/phase05/*`

### Acceptance Criteria

- User can inspect messages, search, view threads, and triage attention items locally.
- Dashboard consumes the same privacy-filtered API paths that tests exercise.
- Dashboard clearly indicates local-first and read-only boundaries.
- Private excluded chats are absent from views.
- E2E evals exercise replay-to-dashboard flows.

### Verification Commands

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:phase05
npm run eval:cumulative
```

### Quality Threshold

- E2E tests pass on seeded fixtures.
- API integration tests and E2E tests prove no visual or API path exposes private excluded chats.
- Dashboard remains usable on standard desktop and narrow viewport sizes.

## Phase 06: Reliability, Polish, Documentation, and Final Evals

### Goal

Harden the MVP, finish documentation, and run final cumulative evals.

### Scope

- Reliability improvements.
- Error handling and recovery.
- Documentation.
- Final eval reports.
- Performance checks on larger synthetic corpora.
- Packaging notes for local use.
- Decision on whether experimental `node:sqlite` remains acceptable for the MVP package or should be replaced before packaging.

### Out of Scope

- New major product surfaces.
- Real WhatsApp production connector unless explicitly moved into future scope.
- Cloud sync.

### Main Files Likely to Change

- `docs/*`
- `README.md`
- `src/*`
- `tests/*`
- `evals/*`
- `fixtures/*`

### Acceptance Criteria

- Full cumulative eval suite passes.
- Final product evals pass quality thresholds.
- Documentation explains local-first boundaries, connector architecture, privacy controls, and workflow.
- Documentation records the SQLite/runtime choice and any remaining production caveats.
- Known limitations are documented.

### Verification Commands

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:final
npm run eval:cumulative
```

### Quality Threshold

- No unresolved P0/P1 defects.
- All phase quality gates pass.
- Final eval report is reproducible.
- Privacy and read-only constraints are verified.
- Storage/runtime packaging decision is documented and tested by final smoke commands.

## Phase 07: Privacy Controls, Identity, and Thread Stakeholders

### Goal

Make the app safe and understandable for real personal data by adding explicit privacy controls, contact/group identity handling, and per-thread stakeholder views before any live WhatsApp connector is used.

### Scope

- Contact, sender, group, and alias identity model.
- Human display names for visible contacts and groups, while retaining stable internal ids.
- Privacy controls for chat include/exclude state.
- Privacy-first manual inclusion default for future live connector data.
- Local data reset/delete and raw event retention settings.
- Privacy audit report.
- Thread stakeholder section showing involved people, group names, message counts, latest activity, and who sent which visible message.
- Dashboard/API updates so names are used instead of phone numbers when names are available.

### Out of Scope

- Real WhatsApp connectivity.
- Contact scraping or group member harvesting.
- Importing the full address book.
- Outbound messaging or automation.
- Intelligence upgrades beyond stakeholder display and privacy controls.

### Main Files Likely to Change

- `src/privacy/*`
- `src/storage/*`
- `src/server/*`
- `src/query/*`
- `fixtures/phase07/*`
- `tests/*`
- `evals/*`
- `docs/*`

### Acceptance Criteria

- User can see and change which chats are included or excluded.
- Direct and group threads show stakeholder sections with human names and sender attribution.
- Group names and contact names appear on visible surfaces when allowed.
- Phone-like ids are hidden or redacted when display names exist.
- Private excluded contacts, groups, aliases, and messages leak nowhere.
- Data reset/delete/retention controls remove derived surfaces as configured.

### Verification Commands

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:phase07
npm run eval:ai
npm run eval:cumulative
```

### Quality Threshold

- Zero tolerated private identity leakage.
- Zero tolerated private message leakage.
- 100% deterministic privacy, identity, stakeholder, and data-control tests pass.
- Existing Phase 00-06 cumulative evals remain green.

## Phase 08: Read-Only Real WhatsApp Connector Pilot

### Goal

Allow carefully controlled testing with a real WhatsApp account through a read-only connector adapter while preserving the internal schema boundary, privacy controls, and no-outbound-automation rule.

### Scope

- Separate connector adapter package boundary.
- Adapter contract tests using recorded/synthetic whatsmeow/wacli-style raw inbound event fixtures.
- Mapping for direct messages, group messages, contact display names, group names, group participant names, sender metadata, timestamps, edits, deletes, duplicates, and reconnection replay.
- Local connector setup/teardown flow with explicit read-only warnings.
- Connector capability manifest declaring inbound-only support and no send capabilities.
- Optional local-only live smoke-test instructions.
- Session/credential redaction and docs.

### Out of Scope

- Sending messages.
- Auto-reply.
- Bulk messaging.
- Contact scraping.
- Group member harvesting.
- Full address book import.
- Cloud sync.
- Mandatory live tests in CI.

### Main Files Likely to Change

- `src/connectors/*`
- `src/events/*`
- `src/privacy/*`
- `src/storage/*`
- `src/server/*`
- `fixtures/phase08/*`
- `tests/*`
- `evals/*`
- `docs/*`

### Acceptance Criteria

- Real-shaped adapter fixtures map into the internal schema and flow through ingestion, search, threading, scoring, stakeholders, AI-query, and dashboard views.
- Core intelligence logic imports no live connector packages.
- Connector exposes no outbound messaging, auto-reply, scraping, or harvesting APIs.
- New live chats default to not indexed, not scored, not queried, and not displayed until included.
- Contact and group names appear in visible surfaces when allowed.

### Verification Commands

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

### Quality Threshold

- Adapter contract tests pass for direct and group messages.
- No outbound connector capability exists.
- Session/auth material is redacted in logs and reports.
- Existing synthetic/mock cumulative evals remain green without live account access.

## Phase 09: Intelligence Quality for Threading, Categories, Search, and Retrieval

### Goal

Improve the usefulness of the app after privacy controls and real inbound ingestion are safe, focusing on better thread grouping, categorization, search/retrieval quality, and stakeholder-aware answers.

### Scope

- Better thread classification for group side conversations, topic shifts, quoted replies, and sender continuity.
- Thread categories such as family, logistics, appointment, delivery, work-adjacent, school, finance/admin, social, and promotional/noise.
- Search ranking that uses contact names, group names, aliases, thread titles, stakeholder names, recency, and score signals.
- Retrieval improvements for AI-query using thread context and stakeholder sections.
- Stakeholder-aware questions such as "what did Priya ask me to do?".
- Optional user correction hooks for thread/category mistakes.
- Expanded realistic golden scenarios.

### Out of Scope

- New real connector capabilities.
- Outbound automation.
- Remote AI provider by default.
- Broad UI redesign unrelated to intelligence workflows.
- Calendar/task/email integrations.

### Main Files Likely to Change

- `src/threads/*`
- `src/query/*`
- `src/search/*`
- `src/scoring/*`
- `src/server/*`
- `fixtures/phase09/*`
- `tests/*`
- `evals/*`

### Acceptance Criteria

- Thread and category quality improves on richer direct and group fixtures.
- Search and retrieval rank results correctly for person, group, topic, time, and action queries.
- AI-query answers are stakeholder-aware, cited, and grounded.
- Unsupported person/group/thread questions still return "not enough evidence".
- Privacy, connector, and read-only gates remain green.

### Verification Commands

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:phase09
npm run eval:ai
npm run eval:cumulative
```

### Quality Threshold

- Thread/category metrics improve against Phase 07/08 baselines.
- Search/retrieval ordered-result quality improves on golden scenarios.
- Stakeholder names are accurate in answers and citations.
- Zero privacy regressions.
