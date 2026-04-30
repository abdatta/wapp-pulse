# Phase 03: Importance, Urgency, and Attention Queue

## Phase Goal

Score messages and threads for importance and urgency, then surface an explainable attention queue.

## Why This Phase Exists

The product should help users know what needs attention now. Scoring and attention ranking turn the searchable corpus and thread model into a practical triage tool.

## Implementation Tasks

- Implement deterministic scoring rules.
- Score importance, urgency, confidence, and combined attention priority.
- Add reason codes and short explanations.
- Use sender, chat, time sensitivity, direct asks, deadlines, mentions, thread activity, and noise signals.
- Suppress noisy promotional chats.
- Implement deterministic staleness and urgency decay with frozen-clock behavior.
- Update scores when messages or thread state changes.
- Implement attention queue queries.
- Add alert threshold configuration.

## Out of Scope

- AI-generated scoring.
- Auto-reply.
- Real connector.
- Full dashboard polish.

## Phase-Specific Evals

- Urgent direct request ranking.
- Time-sensitive group action item ranking.
- Appointment and delivery update ranking.
- Promotional noise suppression.
- Stale urgent-message decay and queue reordering.
- Reason code coverage.
- Private exclusion from score rows, score reasons, alerts, and attention queue output.

## Incremental Evals That Include Previous Phases

- Replay through ingestion, storage, search, threading, and scoring.
- Search and thread evals still pass after scoring indexes are added.
- Delayed, duplicate, edit, and delete scenarios update attention queue correctly.
- Frozen-clock stale/decay scenarios preserve prior ingestion, search, and threading behavior.

## Deterministic Tests Required

- Scoring rule unit tests.
- Attention queue ordering tests.
- Threshold tests.
- Staleness and urgency decay tests with frozen time.
- Score update integration tests.
- Noise false-positive regression tests.
- Private exclusion tests for score storage, reason strings, alert rows, and queue rows.

## AI-Based Evals Required

None if explanations are deterministic reason strings. If natural-language AI explanations are added, evaluate groundedness and usefulness with a stable rubric.

## Quality Threshold

- Urgent-item recall meets golden threshold.
- Promotional false-positive rate remains below threshold.
- 100% of attention items include score, confidence, and reasons.
- No private excluded messages are scored or alerted.
- Stale urgent items decay according to deterministic golden expectations.
- Score reasons contain no private excluded content.
- No regressions in cumulative Phase 00-02 evals.

## Verification Commands

```bash
npm run typecheck
npm test
npm run eval:phase03
npm run eval:cumulative
```

## Expected Failure Modes

- Generic keyword matching over-prioritizes noise.
- Important low-key personal messages are missed.
- Old urgent messages remain high priority after becoming stale.
- Score changes are not propagated after edits or deletes.
- Private excluded chats appear in attention queue.
- Private excluded content leaks through score reason strings.
- Score logic becomes too coupled to `LocalMessageStore`; extract pure scoring helpers if the store starts growing too large.

## Done Criteria

- Phase 03 evals pass.
- Cumulative Phase 00-03 evals pass.
- Attention threshold behavior is documented.
- `ENGINEERING_LOG.md` is updated with final results and the proceed/repeat decision.
