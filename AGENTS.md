# AGENTS.md

This repository is for a local-first WhatsApp intelligence app. It helps a user organize inbound WhatsApp messages they have legitimately received. It is read-only and must not include bulk messaging, spam, auto-reply, contact scraping, group harvesting, or outbound automation.

## Current State

Phase 00, Phase 01, and Phase 02 are complete. The repo now has a TypeScript eval foundation, internal event schema validation, a mock WhatsApp/whatsmeow-style connector harness, synthetic fixtures, replay utilities, redacted eval reports, deterministic tests, SQLite-backed local storage, idempotent ingestion, message projection, replay-to-storage rebuild, basic search, deterministic thread assignment, evolving thread state, and thread-aware search filters.

Product features not yet implemented: importance/urgency scoring, attention queue, AI-query, and dashboard.

Start by reading:

- `PRODUCT_SPEC.md`
- `ARCHITECTURE.md`
- `PLAN.md`
- `EVALS.md`
- `ENGINEERING_LOG.md`
- The relevant file in `PHASES/`

The next recommended implementation step is Phase 03: importance, urgency, and attention queue.

## Product Direction

Build a simple TypeScript application with local-first storage and deterministic evals. The MVP should work without live WhatsApp access by using synthetic message replay and a mock WhatsApp/whatsmeow-style event source.

Core intelligence logic must depend only on the internal message event schema. It must not import or directly depend on whatsmeow, wacli, QR login, phone auth, or live WhatsApp connection code.

## Required Workflow

For every phase:

1. Build or update evals first.
2. Implement the phase.
3. Run phase-specific evals.
4. Run cumulative evals covering all completed phases.
5. Run AI-based evals when outputs are AI-generated or subjective.
6. Inspect failures.
7. Fix implementation or eval issues.
8. Re-run evals.
9. Repeat until the phase quality threshold passes.
10. Update `ENGINEERING_LOG.md` before moving on.

Do not skip cumulative evals. Do not proceed to the next phase if the current phase fails its gate.

## Architecture Rules

- All inbound messages enter through a connector interface.
- Synthetic fixtures, mock connector evals, and future real adapters use the same internal event schema.
- The mock WhatsApp/whatsmeow-style layer is eval-only.
- A future real connector adapter may map live source events into the internal schema, but live WhatsApp access is not required for the MVP.
- Private-chat exclusion happens before indexing, scoring, dashboard display, embeddings, AI prompts, and summaries.
- Logs, eval reports, prompts, and outputs must redact secrets and configured sensitive identifiers.
- AI-query must be retrieval-first and evidence-backed.
- AI-query must check evidence sufficiency before generation; topically related messages are not enough.
- Unsupported AI-query answers must say "not enough evidence".
- Dashboard endpoints must return privacy-filtered data; do not rely on UI components to hide private/raw fields.

## Phase Map

- Phase 00: Evaluation foundation and mock connector harness.
- Phase 01: Foundation, schema, replay, storage, and basic search.
- Phase 02: Live thread classification and evolving thread state.
- Phase 03: Importance, urgency, and attention queue.
- Phase 04: Searchable and AI-queryable corpus.
- Phase 05: Minimal local dashboard.
- Phase 06: Reliability, polish, documentation, and final evals.

Use `PLAN.md` for phase summaries and `PHASES/` for detailed phase instructions.

## Quality Gates

Global gates:

- Typecheck passes.
- Deterministic tests pass.
- Phase-specific evals pass.
- Cumulative evals pass.
- AI-evals pass when applicable.
- Private-chat exclusion has zero leakage.
- Secret redaction has zero leakage.
- No outbound WhatsApp automation exists.

## Engineering Log

Update `ENGINEERING_LOG.md` during each phase with:

- Planned work.
- Eval strategy.
- Implementation summary.
- Bugs or failures found.
- Fixes made.
- Final eval result.
- Decision to proceed or repeat.

If a golden fixture or quality threshold changes, document why.

## Implementation Preferences

- Prefer TypeScript.
- Keep the stack simple and testable.
- Use local SQLite storage for the MVP unless a later phase documents a better reason.
- Prefer deterministic rules before AI behavior.
- Keep AI behavior behind explicit retrieval, redaction, evidence, and eval boundaries.
- Add focused tests with every behavioral change.
- For Phase 03, include stale/urgency decay evals and prove private chats are absent from score rows, score reasons, alerts, and attention queue output.
- For Phase 04, sanitize evidence packs before returning/logging them, not only before model provider calls.
- For Phase 05, define and test the local API boundary before wiring UI views.
- For Phase 06, decide whether experimental `node:sqlite` is acceptable for MVP packaging or should be replaced.

## What To Do Next

Begin Phase 03 by adding scoring and attention fixtures/evals first, then implement deterministic importance, urgency, confidence, reason codes, and attention queue behavior. Keep Phase 00 through Phase 02 cumulative evals passing.
