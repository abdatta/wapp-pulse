# Phase 04: Searchable and AI-Queryable Corpus

## Phase Goal

Make the corpus AI-queryable with retrieval-first, evidence-backed answers.

## Why This Phase Exists

Search finds messages, but users also need natural-language answers such as "what do I need to do today?" AI-query can help only if it is grounded, cited, privacy-preserving, and willing to say "not enough evidence".

## Implementation Tasks

- Implement query retrieval over messages, threads, and scores.
- Build evidence packs with message ids, timestamps, chats, and snippets.
- Redact secrets before prompts.
- Exclude private chats before retrieval and prompting.
- Implement answer generation behind an explicit AI provider boundary or local stub.
- Return citations with answers.
- Return "not enough evidence" for unsupported questions.
- Add AI-eval runner and rubric for generated answers.

## Out of Scope

- Sending answers back to WhatsApp.
- Remote AI calls by default without explicit configuration.
- Unsupported speculation.
- Real connector.

## Phase-Specific Evals

- Retrieval returns expected evidence for golden questions.
- Citation references support generated answers.
- Unsupported questions return "not enough evidence".
- Private excluded chats are unavailable to retrieval and prompts.
- Secret-like content is redacted from prompts and outputs.
- AI rubric evals score groundedness, completeness, refusal quality, privacy, and usefulness.

## Incremental Evals That Include Previous Phases

- Replay through ingestion, storage, search, threading, scoring, retrieval, and AI-query.
- Search and attention evals still pass after query retrieval is added.
- AI answers cite messages from the same corpus state produced by replay.

## Deterministic Tests Required

- Retrieval unit and integration tests.
- Evidence pack construction tests.
- Citation validation tests.
- Redaction tests.
- "Not enough evidence" tests.
- Private exclusion tests.

## AI-Based Evals Required

Required for generated answers and summaries.

Rubric dimensions:

- Groundedness.
- Citation accuracy.
- Completeness.
- Refusal quality.
- Privacy.
- Usefulness.

## Quality Threshold

- Deterministic retrieval and privacy tests pass 100%.
- AI-eval rubric meets configured minimum scores.
- Zero private-chat leakage.
- Zero secret leakage.
- Unsupported questions reliably return "not enough evidence".
- No regressions in cumulative Phase 00-03 evals.

## Verification Commands

```bash
npm run typecheck
npm test
npm run eval:phase04
npm run eval:ai
npm run eval:cumulative
```

## Expected Failure Modes

- Retrieved evidence is topically related but insufficient.
- Answers cite messages that do not support the claim.
- AI fills gaps instead of refusing.
- Private excluded messages enter evidence packs.
- Prompt logs leak sensitive text.

## Done Criteria

- Phase 04 deterministic evals pass.
- Phase 04 AI-evals pass.
- Cumulative Phase 00-04 evals pass.
- AI provider boundary and privacy behavior are documented.
- `ENGINEERING_LOG.md` is updated with final results and the proceed/repeat decision.
