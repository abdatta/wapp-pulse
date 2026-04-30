# Phase 06: Reliability, Polish, Documentation, and Final Evals

## Phase Goal

Harden the MVP, finish documentation, and produce final reproducible eval results.

## Why This Phase Exists

After the core product works, the final phase ensures it is reliable, understandable, privacy-preserving, and ready for future connector work without confusing mocks for production integration.

## Implementation Tasks

- Review and harden error handling.
- Improve recovery from malformed events, interrupted replay, and storage errors.
- Run larger synthetic corpus performance checks.
- Complete README and developer documentation.
- Document local-first storage, privacy boundaries, and connector architecture.
- Document how to run phase and cumulative evals.
- Decide whether experimental `node:sqlite` remains acceptable for MVP packaging or should be replaced with a stable SQLite dependency.
- Document the chosen storage/runtime decision and its implications.
- Document known limitations and future real connector path.
- Clean up eval reports and regression fixtures.

## Out of Scope

- New major product features.
- Real WhatsApp production connector unless explicitly re-scoped.
- Cloud sync.
- Outbound automation.

## Phase-Specific Evals

- Full final product eval suite.
- Larger synthetic corpus replay.
- Failure recovery tests.
- Documentation command checks.
- Storage/runtime packaging smoke checks.
- Privacy and read-only constraint audit.

## Incremental Evals That Include Previous Phases

- Full cumulative Phase 00-06 eval suite.
- All deterministic tests.
- All E2E tests.
- All AI-evals introduced in Phase 04 and Phase 05.

## Deterministic Tests Required

- Regression suite for all prior phase bugs.
- Performance smoke tests for larger fixtures.
- Recovery and error handling tests.
- Documentation command smoke tests.
- Storage/runtime smoke tests that exercise the final packaged command path.
- Final privacy leak checks.

## AI-Based Evals Required

Run all established AI-evals for generated answers or subjective summaries. Add no new AI behavior without adding corresponding deterministic and AI eval coverage.

## Quality Threshold

- Full cumulative eval suite passes.
- No unresolved P0/P1 issues.
- No private-chat or secret leakage.
- Final eval report is reproducible.
- Documentation accurately describes current capabilities and limitations.
- Storage/runtime choice is documented, justified, and verified by final smoke commands.

## Verification Commands

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:final
npm run eval:cumulative
```

## Expected Failure Modes

- Final docs drift from actual commands.
- Larger corpora reveal slow search, thread, or scoring paths.
- Error paths are untested.
- Eval reports are not reproducible.
- `node:sqlite` experimental runtime behavior blocks packaging or causes install/run drift.
- Future connector wording implies live WhatsApp support exists before it does.

## Done Criteria

- Final product evals pass.
- Full cumulative evals pass.
- Documentation is complete and accurate.
- `ENGINEERING_LOG.md` records final eval result and MVP status.
