# AGENTS.md

This repository is for a local-first WhatsApp intelligence app. It helps a user organize inbound WhatsApp messages they have legitimately received. It is read-only and must not include bulk messaging, spam, auto-reply, contact scraping, group harvesting, or outbound automation.

## Current State

Phase 00, Phase 01, Phase 02, Phase 03, Phase 04, Phase 05, Phase 06, and Phase 07 are complete. The repo now has a TypeScript eval foundation, internal event schema validation, a mock WhatsApp/whatsmeow-style connector harness, synthetic fixtures, replay utilities, redacted eval reports, deterministic tests, SQLite-backed local storage, idempotent ingestion, message projection, replay-to-storage rebuild, basic search, deterministic thread assignment, evolving thread state, thread-aware search filters, deterministic importance/urgency scoring, stale urgency decay, score reason codes, an attention queue, retrieval-first AI-query, evidence sufficiency checks, citations, redacted evidence packs, local deterministic answer generation, local AI-eval rubric checks, a privacy-filtered local API, a minimal local dashboard, Phase 06 final evals, large-corpus smoke checks, API hardening, runtime/limitation documentation, Phase 07 identity projection, privacy controls, manual include defaults, contact/group aliases, name-aware search, thread stakeholder sections, and data-control tests.

Product phase status: MVP phase plan is complete through Phase 07. The remaining planned product arc has Phase 08 read-only real WhatsApp connector pilot and Phase 09 intelligence quality.

Start by reading:

- `PRODUCT_SPEC.md`
- `ARCHITECTURE.md`
- `PLAN.md`
- `EVALS.md`
- `ENGINEERING_LOG.md`
- The relevant file in `PHASES/`

The next recommended implementation step is Phase 08: read-only real WhatsApp connector pilot. Keep it behind the connector adapter boundary and preserve Phase 07 privacy/manual-inclusion defaults.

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
- Visible surfaces should use contact names and group names instead of phone numbers or opaque ids when names are available.
- Thread views should include stakeholders: involved people, group context, sender attribution, message counts, and latest activity.
- Private excluded contact names, group names, aliases, and phone-like ids are sensitive and must not leak.

## Phase Map

- Phase 00: Evaluation foundation and mock connector harness.
- Phase 01: Foundation, schema, replay, storage, and basic search.
- Phase 02: Live thread classification and evolving thread state.
- Phase 03: Importance, urgency, and attention queue.
- Phase 04: Searchable and AI-queryable corpus.
- Phase 05: Minimal local dashboard.
- Phase 06: Reliability, polish, documentation, and final evals.
- Phase 07: Privacy controls, identity, and thread stakeholders.
- Phase 08: Read-only real WhatsApp connector pilot.
- Phase 09: Intelligence quality for threading, categories, search, and retrieval.

Use `PLAN.md` for phase summaries and `PHASES/` for detailed phase instructions.

Runtime note: the MVP intentionally keeps `node:sqlite` for local storage. Node.js 22 or newer is required, and Node may print an experimental warning for `node:sqlite`. This is accepted for the MVP prototype but should be revisited before packaged desktop distribution.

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
- For Phase 06, decide whether experimental `node:sqlite` is acceptable for MVP packaging or should be replaced.

## What To Do Next

Start with Phase 08. It should add real-shaped adapter contract fixtures first, then an optional local-only live smoke path. Phase 09 should improve threading, categories, search, and retrieval after connector safety is proven.

For any new work, keep the full gate passing:

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:phase07
npm run eval:final
npm run eval:ai
npm run eval:cumulative
```

Do not add real WhatsApp connectivity, connector credentials, outbound actions, remote AI providers, or new storage dependencies without updating architecture docs and adding deterministic eval coverage first.
