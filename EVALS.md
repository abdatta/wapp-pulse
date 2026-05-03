# Evaluation Strategy

## Global Eval Philosophy

Evaluation is the spine of this project. Every phase must begin by defining or updating evals, then implementation follows. A phase is not complete until both phase-specific and cumulative evals pass the stated threshold.

The system should be easy to test without live WhatsApp access. Synthetic fixtures and a mock WhatsApp/whatsmeow-style connector provide deterministic, realistic, adversarial streams. These are eval tools, not production connector substitutes.

AI-based evals are used only for outputs where deterministic assertions are insufficient. They supplement deterministic tests and never replace them.

## Golden Synthetic Message Dataset Requirements

Golden datasets should be stable, versioned, local, synthetic, and intentionally varied.

Required scenario coverage:

- Direct personal chats.
- Group chats with multiple senders.
- Contact display names, group names, aliases, unknown contacts, renamed contacts, and phone-like ids.
- Group participant metadata and sender attribution.
- Time-sensitive requests.
- Family or friend coordination.
- Appointment and delivery updates.
- Noisy promotional chats.
- Benign chatter.
- Duplicate events.
- Delayed and out-of-order events.
- Malformed events.
- Edited messages.
- Deleted messages.
- Reconnection-like replay.
- Private-chat exclusion.
- Messages containing secrets, tokens, phone-like values, and credential-like text for redaction tests.
- Stale urgent messages and frozen-clock decay scenarios.
- Topically related but insufficient evidence scenarios for AI-query refusal.

Each scenario should define:

- Scenario id and version.
- Fixture authoring date.
- Event list or event generator seed.
- Expected accepted events.
- Expected rejected or quarantined events.
- Expected searchable messages.
- Expected private exclusions.
- Expected thread assignments once threading exists.
- Expected attention rankings once scoring exists.
- Expected evidence sets once AI-query exists.
- Expected identity display names and hidden ids once identity controls exist.
- Expected thread stakeholders once stakeholder sections exist.

## Mock WhatsApp/Whatsmeow-Style Event Simulation Requirements

The mock connector should simulate source behavior that a future adapter may need to handle while still emitting or normalizing into the internal schema.

It must support:

- Direct and group chat event shapes.
- Sender display names and ids.
- Contact display names, group display names, participant display names, missing names, renamed contacts, and phone-like ids.
- WhatsApp-like message ids and chat ids.
- Duplicate delivery.
- Reconnection replay.
- Delayed delivery.
- Out-of-order events.
- Malformed payloads.
- Edits and deletes.
- Reactions if useful.
- Noisy promotional streams.
- Clock control and seeded randomness.

It must not be treated as a production connector. It exists to make development and evals reliable before live connector work.

## Phase-Wise Evals

### Phase 00

- Schema fixture validation.
- Mock connector deterministic replay.
- Duplicate, malformed, delayed, and replay simulation tests.
- Report redaction tests.
- Golden dataset convention tests.

### Phase 01

- Ingestion idempotency tests.
- Storage projection tests.
- Search precision and recall tests.
- Private-chat exclusion tests.
- Replay-to-storage rebuild tests.

### Phase 02

- Thread assignment precision and recall.
- Thread state updates across edits, deletes, duplicates, and delayed events.
- Thread rationale presence.
- Search filtered by thread.

### Phase 03

- Importance and urgency ranking tests.
- Attention queue recall and false-positive tests.
- Staleness and urgency decay tests with frozen clocks.
- Reason-code tests.
- Noise suppression tests.
- Private exclusion from score storage, score reasons, alerts, and attention queue rows.

### Phase 04

- Retrieval correctness tests.
- Evidence sufficiency tests.
- Citation completeness tests.
- "Not enough evidence" tests.
- Redaction and private exclusion tests for evidence packs, prompts, logs, reports, returned answers, and citations.
- AI rubric evals for groundedness, usefulness, and refusal when unsupported.

### Phase 05

- Replay-to-dashboard E2E tests.
- Replay-to-local-API integration tests.
- Search UI tests.
- Thread view tests.
- Attention queue UI tests.
- Privacy boundary UI/API tests.
- Endpoint-level tests that prove UI-visible API shapes cannot expose private/raw fields.

### Phase 06

- Full regression suite.
- Larger corpus performance evals.
- Failure recovery tests.
- Documentation checks.
- Storage/runtime packaging decision checks.
- Final privacy and read-only constraint checks.

### Phase 07

- Privacy include/exclude control tests.
- Identity normalization tests for contacts, groups, participants, aliases, unknown names, and renamed contacts.
- Thread stakeholder section tests for direct and group threads.
- Sender attribution tests proving each visible group message is associated with the correct display name.
- Dashboard/API tests proving names are shown instead of phone numbers when names are available.
- Data reset/delete/retention tests.
- Privacy leak tests for contact names, group names, aliases, private names, phone-like ids, message text, prompts, reports, and dashboard/API payloads.

### Phase 08

- Real-shaped connector adapter contract tests.
- Direct and group inbound message mapping tests.
- Contact/group/participant display-name mapping tests.
- Edit/delete/duplicate/reconnect mapping tests.
- Manual include default tests for newly seen live-shaped chats.
- Connector capability audit proving no outbound send, bulk, auto-reply, scraping, or harvesting APIs exist.
- Session/auth redaction tests.
- Optional local-only live smoke test with explicit manual verification.

### Phase 09

- Thread precision/recall evals on richer direct and group scenarios.
- Category classification evals.
- Search and retrieval ranking evals for person name, group name, alias, topic, time, and action queries.
- Stakeholder-aware AI-query evals.
- Regression evals for noisy group chatter, promotional messages, private identities, and unsupported claims.

## Incremental Evals for Each Phase

Cumulative evals must be preserved as new phases are added.

- Phase 00 cumulative: eval harness and mock connector only.
- Phase 01 cumulative: Phase 00 plus ingestion, storage, replay, and search.
- Phase 02 cumulative: Phase 00-01 plus threading under realistic replay conditions.
- Phase 03 cumulative: Phase 00-02 plus scoring and attention queue.
- Phase 04 cumulative: Phase 00-03 plus retrieval and AI-query.
- Phase 05 cumulative: Phase 00-04 plus local dashboard E2E flows.
- Phase 06 cumulative: all phase suites plus final product scenarios.
- Phase 07 cumulative: Phase 00-06 plus privacy controls, identity projection, and thread stakeholder sections.
- Phase 08 cumulative: Phase 00-07 plus real-shaped connector adapter contract fixtures without requiring live account access.
- Phase 09 cumulative: Phase 00-08 plus improved threading, categories, search, retrieval, and stakeholder-aware AI-query.

Example: Phase 02 evals must not only test threading in isolation. They must also confirm that Phase 01 ingestion, storage, replay, and search still work correctly after thread state is added.

## Final Product Evals

Final evals should verify:

- Deterministic replay from synthetic fixtures.
- Mock connector simulation under adversarial conditions.
- Local storage rebuild from replay.
- Search across the corpus.
- Thread grouping and evolving state.
- Importance and urgency ranking.
- Attention queue usefulness.
- Evidence-backed AI-query.
- Evidence sufficiency gates before answer generation.
- "Not enough evidence" behavior.
- Private-chat exclusion across every layer.
- Redaction in logs, reports, prompts, and outputs.
- Dashboard user flows.
- No outbound WhatsApp actions exist in the MVP.
- Contact and group display names appear on visible surfaces when allowed.
- Thread stakeholder sections correctly show involved people, group context, and sender-message attribution.
- Phone-like ids are hidden or redacted when display names are available.

## Regression Rules

- A phase cannot be accepted if any previous phase cumulative eval fails.
- Golden fixtures should be append-only unless a schema migration explicitly changes them.
- If a fixture expectation changes, the reason must be documented in `ENGINEERING_LOG.md`.
- Bugs discovered by evals should become regression fixtures.
- Flaky tests must be fixed or quarantined with a documented reason before proceeding.
- AI-eval prompts, model settings, and rubrics must be versioned.

## Quality Thresholds

Global minimums:

- Schema validation: 100% pass.
- Deterministic unit and integration tests: 100% pass.
- Private-chat exclusion: zero tolerated leakage.
- Secret redaction: zero tolerated leakage in logs, reports, prompts, and AI outputs.
- Duplicate handling: no duplicate current messages from duplicate events.
- Unsupported AI-query answers: must return "not enough evidence".

Feature thresholds should be defined per phase:

- Search: minimum precision and recall on golden fixtures.
- Threading: minimum assignment precision and recall plus rationale coverage.
- Scoring: minimum urgent-item recall and maximum noisy false-positive rate.
- Scoring: minimum urgent-item recall, maximum noisy false-positive rate, deterministic stale/decay behavior, and reason coverage.
- AI-query: evidence sufficiency, groundedness, citation accuracy, refusal quality, privacy, and usefulness thresholds.
- Dashboard: API integration pass rate, E2E pass rate, and privacy boundary checks.
- Identity/stakeholders: exact display-name matching, sender attribution accuracy, stakeholder completeness, and zero private identity leakage.
- Real connector pilot: adapter contract pass rate, no-outbound capability audit, session redaction, and manual include default checks.
- Intelligence quality: thread/category precision and recall, ordered search/retrieval quality, stakeholder-name accuracy, and AI groundedness.

## Deterministic Eval Strategy

Deterministic evals use:

- Frozen clocks.
- Seeded random generators.
- Stable fixture ids.
- Local temporary databases.
- Explicit expected outputs.
- Snapshot reports only where stable.
- Schema validation before replay.

Test layers:

- Unit tests for pure functions.
- Integration tests for connector-to-storage flows.
- Replay tests for full fixture scenarios.
- E2E tests for dashboard flows.
- Identity projection, privacy control, stakeholder aggregation, and sender attribution tests.
- Regression tests for discovered bugs.

## AI-Based Eval Strategy

AI-based evals apply when outputs are subjective or natural language.

Use a rubric with these dimensions:

- Groundedness: claims are supported by retrieved messages.
- Citation accuracy: cited messages support the answer.
- Stakeholder accuracy: contact and group names in the answer match retrieved evidence.
- Completeness: answer includes the important supported facts.
- Refusal quality: unsupported questions return "not enough evidence".
- Privacy: excluded or redacted data is absent.
- Usefulness: answer is clear and actionable without inventing facts.

AI-eval inputs must include:

- Question.
- Retrieved evidence set.
- Generated answer.
- Expected facts.
- Forbidden claims.
- Private or secret tokens that must not appear.

AI-eval reports must include rubric scores, pass/fail status, model and prompt version, and redacted examples.

## Eval Reporting Format

Each eval run should emit a machine-readable report and a concise human summary.

Suggested report fields:

```json
{
  "runId": "2026-04-30T18:00:00.000Z-phase01",
  "phase": "phase01",
  "suite": "cumulative",
  "scenarioIds": ["direct-urgent-v1", "group-noisy-v1"],
  "gitCommit": "unknown",
  "connectorMode": "synthetic-replay",
  "startedAt": "2026-04-30T18:00:00.000Z",
  "finishedAt": "2026-04-30T18:00:03.000Z",
  "summary": {
    "passed": 120,
    "failed": 0,
    "skipped": 0
  },
  "metrics": {
    "searchPrecision": 1.0,
    "searchRecall": 1.0
  },
  "aiEval": null,
  "privacy": {
    "privateLeakCount": 0,
    "secretLeakCount": 0
  },
  "reproCommand": "npm run eval:cumulative",
  "failures": []
}
```

Reports must redact message content when failure samples could contain secrets or private excluded data.
