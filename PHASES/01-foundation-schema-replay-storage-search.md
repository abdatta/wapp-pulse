# Phase 01: Foundation, Schema, Replay, Storage, and Basic Search

## Phase Goal

Ingest normalized events through the connector interface, store them locally, project current message state, and provide basic search.

## Why This Phase Exists

The product needs a reliable local corpus before it can build threads, scores, alerts, or AI-query. This phase proves that synthetic and mock connector events can become durable, searchable local data while respecting privacy boundaries.

## Implementation Tasks

- Implement internal event schema validation.
- Implement event normalization boundaries.
- Implement local SQLite storage.
- Implement idempotent event ingestion.
- Implement message projection from create/edit/delete events.
- Implement basic full-text search and metadata filters.
- Enforce private-chat exclusion before indexing.
- Add replay-to-storage rebuild flow.
- Add redacted ingestion diagnostics.

## Out of Scope

- Thread classification.
- Importance or urgency scoring.
- AI-query.
- Dashboard.
- Real WhatsApp connector.

## Phase-Specific Evals

- Valid fixture ingestion.
- Duplicate event ingestion.
- Malformed event rejection or quarantine.
- Edit/delete projection.
- Search by text, chat, sender, date, and message id.
- Private-chat exclusion from search.
- Replay rebuild from empty local database.

## Incremental Evals That Include Previous Phases

- Phase 00 mock connector replay into Phase 01 ingestion.
- Phase 00 malformed and duplicate scenarios through storage.
- Cumulative fixture validation plus search assertions.

## Deterministic Tests Required

- Event schema unit tests.
- Storage migration or initialization tests.
- Idempotency tests.
- Search index tests.
- Private exclusion tests.
- Replay rebuild integration tests.

## AI-Based Evals Required

None. Search quality should be deterministic in this phase.

## Quality Threshold

- 100% deterministic test pass rate.
- No duplicate current messages from duplicate events.
- Search meets golden precision/recall thresholds.
- Private excluded chats do not appear in search results or indexes.
- Malformed events do not crash ingestion.

## Verification Commands

```bash
npm run typecheck
npm test
npm run eval:phase01
npm run eval:cumulative
```

## Expected Failure Modes

- Idempotency key choice allows duplicate messages.
- Deleted messages remain searchable.
- Edited messages leave stale index entries.
- Private excluded chats are stored in derived indexes.
- Replay rebuild produces different state than live ingestion.

## Done Criteria

- Phase 01 evals pass.
- Cumulative Phase 00-01 evals pass.
- Storage and search behavior are documented.
- `ENGINEERING_LOG.md` is updated with final results and the proceed/repeat decision.
