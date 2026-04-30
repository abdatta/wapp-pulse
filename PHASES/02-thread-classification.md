# Phase 02: Live Thread Classification and Evolving Thread State

## Phase Goal

Group messages into evolving threads with deterministic, explainable logic.

## Why This Phase Exists

Chronological chat logs are not enough for attention management. Threads provide the product unit that later scoring, search, dashboard views, and AI-query can reason over.

## Implementation Tasks

- Define thread records and message-to-thread assignments.
- Implement deterministic thread heuristics.
- Use temporal proximity, chat continuity, replies, quoted messages, sender continuity, keywords, and entity overlap.
- Update thread state on message create, edit, delete, delayed events, and duplicate replay.
- Store thread rationale and confidence.
- Add search filters by thread.
- Add thread fixture expectations.

## Out of Scope

- AI-generated thread summaries.
- Scoring and attention queue.
- Dashboard UI.
- Real connector.

## Phase-Specific Evals

- Thread assignment on direct chat scenarios.
- Thread assignment on group chat scenarios.
- Avoiding over-merge in noisy promotional scenarios.
- Edit/delete thread state updates.
- Delayed and out-of-order event handling.
- Thread rationale coverage.

## Incremental Evals That Include Previous Phases

- Phase 00 replay scenarios into Phase 01 ingestion and Phase 02 threading.
- Search still returns correct results after thread indexing.
- Duplicate and malformed event scenarios preserve storage and thread consistency.

## Deterministic Tests Required

- Thread heuristic unit tests.
- Thread state transition tests.
- Integration tests from replay to thread assignments.
- Regression tests for over-merge and under-merge cases.
- Private exclusion tests for thread creation.

## AI-Based Evals Required

None if thread labels and rationales are deterministic. If model-generated summaries are introduced, add AI groundedness evals before accepting the phase.

## Quality Threshold

- Thread assignment precision and recall meet golden thresholds.
- 100% of assigned threads include rationale or reason codes.
- No private excluded messages appear in threads.
- No regressions in Phase 00 or Phase 01 cumulative evals.

## Verification Commands

```bash
npm run typecheck
npm test
npm run eval:phase02
npm run eval:cumulative
```

## Expected Failure Modes

- Unrelated group messages merge into one thread.
- Related direct messages split too aggressively.
- Delayed events create duplicate threads.
- Edits or deletes leave stale thread state.
- Private excluded chats influence thread assignment.

## Done Criteria

- Phase 02 evals pass.
- Cumulative Phase 00-02 evals pass.
- Thread thresholds and known limitations are documented.
- `ENGINEERING_LOG.md` is updated with final results and the proceed/repeat decision.
