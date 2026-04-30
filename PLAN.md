# Implementation Plan

This project will be built in seven phases. Phase 00 establishes the evaluation foundation first. Phases 01-06 add product capability while preserving cumulative evals.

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
