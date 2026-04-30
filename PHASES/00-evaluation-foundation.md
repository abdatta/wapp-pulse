# Phase 00: Evaluation Foundation and Mock Connector Harness

## Phase Goal

Create the reusable test and eval foundation that every later phase depends on.

## Why This Phase Exists

The MVP must work without live WhatsApp access, and the project should be built through verifiable increments. This phase creates deterministic synthetic replay, a mock WhatsApp/whatsmeow-style event source, golden fixture conventions, and report formats before product features are implemented.

## Implementation Tasks

- Initialize a simple TypeScript test/eval project structure.
- Define the initial internal message event schema for fixtures and connector output.
- Create fixture directory conventions and schema validation.
- Build a mock WhatsApp/whatsmeow-style event source for evals.
- Support direct chats, group chats, sender metadata, timestamps, duplicates, malformed events, noisy promotional chats, delayed events, edits, deletes, and reconnection-like replay behavior.
- Build scenario replay utilities with frozen time and seeded randomness.
- Build eval runner structure for phase-specific and cumulative suites.
- Build report writer with redaction.
- Document golden dataset conventions.
- Define AI-eval conventions for later phases.

## Out of Scope

- Production storage.
- Search.
- Threading.
- Scoring.
- Dashboard.
- Real WhatsApp connectivity.
- Outbound messaging.

## Phase-Specific Evals

- Fixture schema validation suite.
- Mock connector deterministic replay suite.
- Duplicate event simulation suite.
- Malformed event simulation suite.
- Delayed and out-of-order replay suite.
- Edited/deleted message event simulation suite.
- Reconnection replay suite.
- Redacted report output suite.

## Incremental Evals

Since this is the first phase, cumulative evals equal Phase 00 evals. Preserve this suite for all later phases.

## Deterministic Tests Required

- Given the same seed and fixture, the mock connector emits the same event sequence.
- Duplicate simulation emits expected repeated ids.
- Malformed simulation produces expected validation failures.
- Redaction removes configured secrets from reports.
- Private excluded fixtures are labeled consistently.

## AI-Based Evals Required

None for product behavior. Define AI-eval file conventions and rubric format for later phases.

## Quality Threshold

- 100% deterministic test pass rate.
- 100% fixture schema validation pass rate for valid fixtures.
- Invalid fixtures fail with useful redacted errors.
- Reports are reproducible.
- No private excluded message content or configured secrets appear in reports.

## Verification Commands

```bash
npm install
npm run typecheck
npm test
npm run eval:phase00
npm run eval:cumulative
```

## Expected Failure Modes

- Fixture schema drifts from internal event schema.
- Mock connector behavior is nondeterministic.
- Reconnection replay produces unstable ordering.
- Reports leak fixture secrets.
- Malformed events crash the runner instead of becoming failures.

## Done Criteria

- Phase 00 evals pass.
- Cumulative evals pass.
- Golden fixture conventions are documented.
- `ENGINEERING_LOG.md` records the implementation summary, failures, fixes, final eval result, and decision to proceed or repeat.
