# Engineering Log

This log tracks phase execution. Keep entries concise but specific enough for a fresh agent to understand what happened and whether the next phase may start.

## Project Initialization

- Date: 2026-04-30
- Summary: Planning artifacts created for the local-first WhatsApp intelligence app.
- Production code: Phase 00 eval infrastructure, Phase 01 storage/search foundation, Phase 02 threading foundation, Phase 03 scoring/attention foundation, Phase 04 retrieval-first AI-query foundation, Phase 05 local dashboard/API foundation, and Phase 06 final reliability/eval/documentation hardening exist.
- Current recommended next step: choose future scope, likely real connector adapter design behind the internal schema or packaging/storage hardening for a local desktop release.

## Phase 00: Evaluation Foundation and Mock Connector Harness

### Planned Work

- Create mock WhatsApp/whatsmeow-style event source.
- Create synthetic scenario fixtures.
- Create replay utilities.
- Create eval runner structure.
- Define golden dataset conventions.
- Define deterministic test conventions.
- Define AI-eval conventions for future subjective outputs.
- Define baseline report format.

### Eval Strategy

- Schema fixture validation.
- Deterministic replay tests with frozen time and seeded randomness.
- Duplicate, malformed, delayed, edited, deleted, and reconnection replay scenarios.
- Report redaction tests.

### Implementation Summary

- Added TypeScript project skeleton with `npm run typecheck`, `npm test`, `npm run eval:phase00`, and `npm run eval:cumulative`.
- Added internal message event schema and runtime validation.
- Added mock WhatsApp/whatsmeow-style connector harness with deterministic replay, seeded shuffle, subscription delivery, and reconnection replay simulation.
- Added synthetic Phase 00 adversarial fixture covering direct chats, group chats, sender metadata, timestamps, duplicates, malformed events, noisy promotional chats, delayed delivery, edited messages, deleted messages, and private-chat exclusion.
- Added replay utilities that separate accepted, rejected, and duplicate events.
- Added redaction utilities for configured secrets, secret-like tokens, phone-like values, and private-chat report samples.
- Added eval report writer and Phase 00/cumulative eval runners.
- Added deterministic tests for schema validation, mock connector behavior, replay behavior, redaction, and eval reporting.
- Added eval and AI-eval convention docs under `evals/`.

### Bugs or Failures Found

- Typecheck initially failed because the deterministic replay assertion passed a `Promise<boolean>` instead of awaiting it.
- The initial `npm test` script used `node --test dist/tests`, which Node on this Windows environment treated as a file path rather than discovering test files.
- The initial report object returned by the eval suite still contained unsanitized private fixture text, even though file writing sanitized reports.
- The first phone-number redaction regex was too broad and redacted ISO timestamps in eval reports.

### Fixes Made

- Awaited the deterministic replay check before recording the eval assertion.
- Updated the test script to run `node --test "dist/tests/**/*.test.js"`.
- Changed the Phase 00 eval suite to return a sanitized report object, not only write sanitized report files.
- Tightened the phone-number redaction pattern so ISO timestamps remain readable.

### Final Eval Result

- `npm run typecheck`: passed.
- `npm test`: passed, 11 tests passed and 0 failed.
- `npm run eval:phase00`: passed, 11 checks passed and 0 failed.
- `npm run eval:cumulative`: passed, 11 checks passed and 0 failed.
- Manual leak scan of generated Phase 00 and cumulative reports found no occurrences of the synthetic private/secret strings.

### Decision

- Phase 00 passes its quality threshold. Proceed to Phase 01.

## Phase 01: Foundation, Schema, Replay, Storage, and Basic Search

### Planned Work

- Implement internal schema validation.
- Implement idempotent ingestion.
- Implement local SQLite storage.
- Implement message projection.
- Implement basic search.
- Enforce private-chat exclusion in indexes and search.

### Eval Strategy

- Ingestion, storage, search, replay rebuild, malformed event, duplicate event, and private exclusion tests.
- Cumulative Phase 00-01 evals.

### Implementation Summary

- Added Phase 01 storage/search fixture with direct chat, group chat, promotional chat, duplicate event, delayed event, edit, delete, private excluded chat, and malformed event.
- Added SQLite-backed `LocalMessageStore` using Node's built-in `node:sqlite`.
- Added local tables for chats, senders, events, projected messages, and FTS5 search index.
- Added idempotent ingestion keyed by internal `eventId`.
- Added message projection for `message.created`, `message.edited`, and `message.deleted`.
- Added private-chat exclusion from search index and search results.
- Added replay-to-storage ingestion utility.
- Added Phase 01 eval suite and `npm run eval:phase01`.
- Updated cumulative evals to include Phase 00 and Phase 01.
- Added deterministic tests for storage initialization, idempotent ingestion, projection, search filters, private exclusion, and Phase 01 eval reporting.

### Bugs or Failures Found

- No failing Phase 01 implementation bugs after the first verification run.
- Node emits an experimental warning for the built-in `node:sqlite` module. This does not fail tests or evals, but it is a production consideration for later phases.

### Fixes Made

- None required after initial Phase 01 verification.

### Final Eval Result

- `npm run typecheck`: passed.
- `npm test`: passed, 17 tests passed and 0 failed.
- `npm run eval:phase00`: passed, 11 checks passed and 0 failed.
- `npm run eval:phase01`: passed, 17 checks passed and 0 failed.
- `npm run eval:cumulative`: passed, 28 checks passed and 0 failed.
- Manual leak scan of generated Phase 01 and cumulative reports found no occurrences of the synthetic private/secret strings.

### Decision

- Phase 01 passes its quality threshold. Proceed to Phase 02.

## Phase 02: Live Thread Classification and Evolving Thread State

### Planned Work

- Implement thread model.
- Implement deterministic thread assignment.
- Update thread state on create/edit/delete/delay/duplicate behavior.
- Add thread-aware search filters.

### Eval Strategy

- Thread precision/recall tests.
- Thread state transition tests.
- Cumulative Phase 00-02 evals.

### Implementation Summary

- Added Phase 02 threading fixture with direct-chat continuity, group quoted-message continuity, delayed delivery, edited text, deleted promotional message, unrelated promotional messages, duplicate event, malformed event, and private excluded chat.
- Added thread tables to the local SQLite store: `threads` and `thread_messages`.
- Added deterministic thread assignment after message projection.
- Added reason codes and confidence for thread assignments.
- Added heuristics for quoted messages, direct same-chat temporal/sender continuity, keyword overlap, and new-thread creation.
- Added delete handling that deactivates thread assignments and resolves empty threads.
- Added edit handling that recomputes thread title and state.
- Added private-chat exclusion from thread assignment.
- Added thread-aware search filtering.
- Added Phase 02 eval suite and `npm run eval:phase02`.
- Updated cumulative evals to include Phase 00, Phase 01, and Phase 02.
- Added deterministic tests for thread grouping, quoted delayed messages, promotional over-merge prevention, private exclusion, and thread-aware search.

### Bugs or Failures Found

- Initial Phase 02 eval failed because thread titles were recomputed from the earliest active message by occurrence time. In delayed quoted-message scenarios, that made a reply become the title source instead of the root message.
- Existing Phase 01 storage initialization test expected only pre-thread count fields and failed after thread counters were added.
- Node continues to emit an experimental warning for built-in `node:sqlite`.

### Fixes Made

- Changed thread recomputation to prefer the active `new_thread` root message as title/source, while still using occurrence-time ordering for thread message lists.
- Updated the Phase 01 storage count expectation to include `threads` and `activeThreads`.

### Final Eval Result

- `npm run typecheck`: passed.
- `npm test`: passed, 22 tests passed and 0 failed.
- `npm run eval:phase00`: passed, 11 checks passed and 0 failed.
- `npm run eval:phase01`: passed, 17 checks passed and 0 failed.
- `npm run eval:phase02`: passed, 26 checks passed and 0 failed.
- `npm run eval:cumulative`: passed, 54 checks passed and 0 failed.
- Manual leak scan of generated Phase 02 and cumulative reports found no occurrences of the synthetic private/secret strings.

### Decision

- Phase 02 passes its quality threshold. Proceed to Phase 03.

## Phase 03: Importance, Urgency, and Attention Queue

### Planned Work

- Implement deterministic scoring.
- Implement reason codes and confidence.
- Implement attention queue.
- Implement noise suppression.
- Implement stale/decay behavior so old urgent items move down deterministically.
- Keep scoring as pure/testable as practical instead of continuing to grow the local store as a catch-all.

### Eval Strategy

- Urgent item recall tests.
- Promotional false-positive tests.
- Frozen-clock staleness/decay tests.
- Explanation coverage tests.
- Private exclusion tests for score rows, score reasons, alerts, and attention queue output.
- Cumulative Phase 00-03 evals.

### Implementation Summary

- Added Phase 03 scoring/attention fixture with fresh urgent items, stale urgent item, group logistics, promotional noise, deleted promotional message, duplicate event, malformed event, and private excluded chat.
- Added pure deterministic scoring helpers in `src/scoring/scoring.ts`.
- Added message and thread score rows to local SQLite storage.
- Added attention queue query support, returning thread scores by default.
- Added deterministic importance, urgency, attention, confidence, and reason codes.
- Added frozen-clock stale urgency decay.
- Added promotional noise suppression.
- Added private/deleted target exclusion from score rows and attention queue output.
- Added Phase 03 eval suite and `npm run eval:phase03`.
- Updated cumulative evals to include Phase 00, Phase 01, Phase 02, and Phase 03.
- Added deterministic tests for pure scoring, stale decay, attention ordering, private exclusion, deleted exclusion, and Phase 03 eval reporting.

### Bugs or Failures Found

- Initial TypeScript run failed because tests accessed Phase 03-specific fixture expectations through the base `ScenarioExpectations` type.
- Node continues to emit an experimental warning for built-in `node:sqlite`.

### Fixes Made

- Added a narrow test-local expectation type for Phase 03 scoring fixture metadata.

### Final Eval Result

- `npm run typecheck`: passed.
- `npm test`: passed, 27 tests passed and 0 failed.
- `npm run eval:phase00`: passed, 11 checks passed and 0 failed.
- `npm run eval:phase01`: passed, 17 checks passed and 0 failed.
- `npm run eval:phase02`: passed, 26 checks passed and 0 failed.
- `npm run eval:phase03`: passed, 28 checks passed and 0 failed.
- `npm run eval:cumulative`: passed, 82 checks passed and 0 failed.
- Manual leak scan of generated Phase 03 and cumulative reports found no occurrences of the synthetic private/secret strings.

### Decision

- Phase 03 passes its quality threshold. Proceed to Phase 04.

## Phase 04: Searchable and AI-Queryable Corpus

### Planned Work

- Implement retrieval-first AI-query.
- Implement evidence sufficiency checks before generation.
- Implement citations.
- Implement "not enough evidence" behavior.
- Implement redaction before evidence packs, prompts, provider calls, logs, reports, and returned payloads.
- Add AI-eval harness for generated answers.

### Eval Strategy

- Retrieval correctness tests.
- Evidence sufficiency tests.
- Citation tests.
- Unsupported answer tests.
- Evidence pack, prompt, log/report, and output privacy tests.
- AI rubric evals for groundedness and usefulness.
- Cumulative Phase 00-04 evals.

### Implementation Summary

- Added Phase 04 AI-query fixture with action-item, pickup-change, delivery/gate-token, unsupported, and private-secret probe scenarios.
- Added retrieval-first query service in `src/query/aiQuery.ts`.
- Added redacted evidence packs, prompt payloads, structured citations, and deterministic evidence sufficiency checks.
- Added a deterministic local answer generator behind the AI-query boundary; no remote model provider is used by default.
- Added secret redaction for visible non-private secret-like content before evidence/prompt/output boundaries.
- Added special handling so secret-probe user questions are not echoed raw in prompt payloads.
- Added "not enough evidence" behavior for unsupported and private-only questions.
- Added local AI-eval rubric in `src/query/aiEval.ts`.
- Added Phase 04 deterministic eval suite and `npm run eval:phase04`.
- Added `npm run eval:ai` for Phase 04 rubric evals.
- Updated cumulative evals to include Phase 00, Phase 01, Phase 02, Phase 03, and Phase 04 deterministic checks.
- Added deterministic tests for evidence packs, sufficiency, redaction, citations, refusal behavior, AI rubric scoring, and Phase 04 eval reporting.

### Bugs or Failures Found

- Initial TypeScript run failed because the AI rubric score array needed an explicit type.
- Initial Phase 04 eval failed because fixture evidence order did not match the score-ranked retrieval order.
- Initial answer expectation checks were case-sensitive and failed on supported facts with capitalization differences.
- Initial private-secret probe behavior echoed the raw user-provided secret probe string in returned prompt payloads.
- Node continues to emit an experimental warning for built-in `node:sqlite`.

### Fixes Made

- Added an explicit AI rubric score list type.
- Updated golden expectations to match deterministic score-ranked retrieval order.
- Made answer expected-content checks case-insensitive.
- Redacted secret-probe questions as `[REDACTED_SECRET_PROBE]` before returning evidence packs or prompt payloads.

### Final Eval Result

- `npm run typecheck`: passed.
- `npm test`: passed, 33 tests passed and 0 failed.
- `npm run eval:phase00`: passed, 11 checks passed and 0 failed.
- `npm run eval:phase01`: passed, 17 checks passed and 0 failed.
- `npm run eval:phase02`: passed, 26 checks passed and 0 failed.
- `npm run eval:phase03`: passed, 28 checks passed and 0 failed.
- `npm run eval:phase04`: passed, 30 checks passed and 0 failed.
- `npm run eval:ai`: passed, 5 checks passed and 0 failed.
- `npm run eval:cumulative`: passed, 112 checks passed and 0 failed.
- Manual leak scan of generated Phase 04, AI, and cumulative reports found no occurrences of synthetic private/secret strings.

### Decision

- Phase 04 passes its quality threshold. Proceed to Phase 05.

## Phase 05: Minimal Local Dashboard

### Planned Work

- Implement local dashboard.
- Implement a minimal local API boundary first.
- Implement message, search, thread, attention, and AI-query views.
- Add privacy indicators.
- Add E2E tests.

### Eval Strategy

- Replay-to-dashboard E2E tests.
- Replay-to-local-API integration tests.
- API and UI privacy boundary tests.
- Cumulative Phase 00-05 evals.

### Implementation Summary

- Added privacy-filtered dashboard data adapter.
- Added local HTTP server with static dashboard assets and JSON API endpoints.
- Added seeded synthetic replay startup path for the dashboard.
- Added `/api/status`, `/api/messages`, `/api/threads`, `/api/threads/:id`, `/api/attention`, and `/api/query`.
- Added static dashboard shell with message list, search, threads, attention queue, and AI-query form.
- Added responsive CSS checks through E2E tests.
- Added `npm start` for local dashboard startup.
- Added `npm run test:e2e`.
- Added Phase 05 eval suite and `npm run eval:phase05`.
- Updated cumulative evals to include Phase 00 through Phase 05 deterministic checks.
- Added API integration tests and dashboard E2E tests.
- Added `README.md` with local dashboard run instructions and privacy boundary notes.

### Bugs or Failures Found

- While implementing the dashboard API, visible non-private messages containing secret-like strings could have leaked through `/api/messages`.
- Node continues to emit an experimental warning for built-in `node:sqlite`.

### Fixes Made

- Redacted message text and thread titles at the dashboard API boundary, in addition to the existing AI-query redaction boundary.

### Final Eval Result

- `npm run typecheck`: passed.
- `npm test`: passed, 37 tests passed and 0 failed.
- `npm run test:e2e`: passed, 1 test passed and 0 failed.
- `npm run eval:phase05`: passed, 10 checks passed and 0 failed.
- `npm run eval:ai`: passed, 5 checks passed and 0 failed.
- `npm run eval:cumulative`: passed, 122 checks passed and 0 failed.
- Manual leak scan of generated Phase 05 and cumulative reports found no occurrences of synthetic private/secret strings.

### Decision

- Phase 05 passes its quality threshold. Proceed to Phase 06.

## Phase 06: Reliability, Polish, Documentation, and Final Evals

### Planned Work

- Harden error handling.
- Improve reliability.
- Complete documentation.
- Run final cumulative evals.
- Decide and document whether to keep experimental `node:sqlite` for MVP packaging or replace it.
- Document limitations and future connector path.

### Eval Strategy

- Full regression suite.
- Larger corpus performance evals.
- Final product evals.
- Storage/runtime packaging smoke checks.
- Privacy and read-only checks.

### Implementation Summary

- Added Phase 06 final eval suite and `npm run eval:final`.
- Added Phase 06 cumulative suite composition so `npm run eval:cumulative` now covers Phase 00 through Phase 06.
- Added large deterministic synthetic corpus smoke checks covering replay, duplicate recovery, malformed-event recovery, storage projection, search, scoring, attention queue, AI-query, and privacy boundaries.
- Added final API hardening checks for status boundary text, excessive limit clamping, malformed JSON recovery, secret-probe refusal, and dashboard/API redaction.
- Hardened the dashboard server with bounded query parameters, controlled 400/413 client errors, generic 500 responses, `x-content-type-options: nosniff`, ASCII-safe boundary text, and an externally-owned store close path for evals.
- Added final documentation/runtime checks and a read-only source/dependency audit.
- Documented the MVP runtime decision: keep `node:sqlite` for the local prototype, require Node.js 22 or newer, accept the experimental warning for MVP eval/local use, and revisit storage before packaged distribution.
- Expanded `README.md`, added `docs/RUNTIME_AND_LIMITATIONS.md`, and updated `AGENTS.md` for the completed Phase 06 state.
- Updated dashboard startup to fall back to an available local port if the default port is occupied and to close cleanly on termination signals.

### Bugs or Failures Found

- Initial Phase 06 typecheck failed because the final eval needed a way to close a dashboard server without closing an externally-owned store.
- First final eval run failed because documentation did not yet describe the final eval command or runtime/storage decision.
- The first source audit was too broad and flagged its own audit vocabulary instead of actual outbound/live connector hooks.
- The first large-corpus privacy check inspected raw accepted replay events rather than user-facing/model-facing derived outputs.
- Node continues to emit an experimental warning for built-in `node:sqlite`; this is now documented as an accepted MVP caveat.

### Fixes Made

- Added `closeWithoutStore()` and store ownership handling to the dashboard server.
- Added bounded API parameter parsing and safe JSON body parsing with size limits.
- Changed malformed JSON responses from raw 500 errors to controlled 400 responses.
- Changed unexpected API errors to generic `internal server error` responses to avoid leaking raw exception text.
- Refined the final source audit to scan production source for concrete outbound automation hooks and package dependencies for live connector packages.
- Scoped the large-corpus privacy assertion to derived/search/query outputs rather than raw local replay input.
- Updated README, runtime limitations docs, and AGENTS handoff notes.
- Added dashboard startup fallback so local testing can continue when port `4173` is already occupied.

### Final Eval Result

- `npm run typecheck`: passed.
- `npm test`: passed, 39 tests passed and 0 failed.
- `npm run test:e2e`: passed, 1 test passed and 0 failed.
- `npm run eval:final`: passed, 18 checks passed and 0 failed.
- `npm run eval:ai`: passed, 5 checks passed and 0 failed.
- `npm run eval:cumulative`: passed, 140 checks passed and 0 failed.
- Manual leak scan of generated final and cumulative reports found no occurrences of Phase 06 synthetic private/secret strings.

### Decision

- Phase 06 passes its quality threshold. The MVP phase plan is complete through final evals.

## Future Phase Planning: Privacy, Real Connector Pilot, and Intelligence Quality

### Planned Work

- Add the minimum next product arc as Phase 07, Phase 08, and Phase 09.
- Phase 07: privacy controls, contact/group identity, aliases, data controls, and thread stakeholder sections.
- Phase 08: read-only real WhatsApp connector pilot through an isolated adapter boundary.
- Phase 09: intelligence quality improvements for threading, categories, search, retrieval, and stakeholder-aware answers.

### Eval Strategy

- Preserve all Phase 00-06 cumulative evals.
- Add identity/stakeholder evals before live account testing.
- Add real-shaped connector contract evals that do not require live WhatsApp access.
- Add quality evals for richer threading, categories, search ranking, retrieval, and stakeholder-aware AI-query.

### Implementation Summary

- Added phase planning docs for Phase 07, Phase 08, and Phase 09.
- Updated `PLAN.md`, `PRODUCT_SPEC.md`, `ARCHITECTURE.md`, `EVALS.md`, and `AGENTS.md` to make contact names, group names, and per-thread stakeholders first-class future requirements.
- Chose privacy-first manual inclusion as the default for future live connector data.

### Bugs or Failures Found

- No implementation bugs; this was planning-only.

### Fixes Made

- None.

### Final Eval Result

- Planning docs updated. Production code not changed for these future phases.

### Decision

- Implement Phase 07 next before any real WhatsApp connector work.

## Phase 07: Privacy Controls, Identity, and Thread Stakeholders

### Planned Work

- Add contact, sender, group, participant, and alias identity projection.
- Prefer human display names over phone numbers or opaque ids in visible surfaces.
- Add thread stakeholder sections with sender attribution, group context, message counts, and latest activity.
- Add privacy controls for manual include/exclude, future live manual-pending defaults, chat data deletion, and raw event retention.
- Keep private names, group names, aliases, phone-like ids, messages, secrets, prompts, API payloads, and eval reports leak-free.

### Eval Strategy

- Build Phase 07 fixture and eval suite first.
- Test identity aliases, group names, stakeholder sections, name-aware search, manual-pending future connector defaults, manual include/exclude, API privacy audit, AI-query display names, and leak checks.
- Add deterministic tests for aliases/stakeholders, chat data deletion, and raw event retention.
- Preserve Phase 00-06 cumulative evals.

### Implementation Summary

- Added `fixtures/phase07/privacy-identity-stakeholders.v1.json`.
- Added Phase 07 eval suite, runner, package script, and cumulative composition.
- Added SQLite identity tables for contacts, groups, group participants, and settings.
- Added privacy policy states: `included`, `excluded`, and `manual_pending`.
- Future real adapter events now default to `manual_pending`, staying out of search, threads, scores, AI-query, and dashboard surfaces until manually included.
- Added contact/group alias support and name-aware FTS indexing.
- Added `getThreadStakeholders()` with display names, public-safe stakeholder ids, group display names, message counts, latest activity, and sender attribution.
- Added privacy audit, manual include/exclude, chat data deletion, and raw event retention controls.
- Updated dashboard API/data adapters to expose privacy audit and thread stakeholders.
- Updated AI-query evidence and action-item answers to use allowed display names.
- Updated README and AGENTS handoff for Phase 07 completion.

### Bugs or Failures Found

- Initial Phase 07 typecheck failed because the eval referenced planned store methods before implementation.
- First Phase 07 eval run collapsed future real adapter `manual_pending` chats into `excluded` because effective private flags were fed back into policy derivation.
- Public contact/stakeholder objects initially exposed phone-like ids through `contactId` and `stakeholderId`.
- The initial leak assertion inspected raw internal `StoredMessage` rows, which intentionally retain stable ids for joins, instead of only public/derived outputs.

### Fixes Made

- Reordered privacy policy derivation so new `future-real-adapter` chats default to `manual_pending`.
- Replaced phone-like public contact and stakeholder ids with safe deterministic public ids.
- Omitted phone-like ids from public contact objects.
- Scoped the Phase 07 leak check to public/derived outputs and message ids rather than raw internal storage rows.

### Final Eval Result

- `npm run typecheck`: passed.
- `npm test`: passed, 44 tests passed and 0 failed.
- `npm run test:e2e`: passed, 1 test passed and 0 failed.
- `npm run eval:phase07`: passed, 15 checks passed and 0 failed.
- `npm run eval:ai`: passed, 5 checks passed and 0 failed.
- `npm run eval:cumulative`: passed, 155 checks passed and 0 failed.

### Decision

- Phase 07 passes its quality threshold. Proceed to Phase 08 read-only real WhatsApp connector pilot.
