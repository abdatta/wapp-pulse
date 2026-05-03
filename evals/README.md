# Eval Conventions

Phase evals are implemented as TypeScript runners under `src/evals/` and invoked through npm scripts.

Required commands:

- `npm run eval:phase00`
- `npm run eval:phase01`
- `npm run eval:phase02`
- `npm run eval:phase03`
- `npm run eval:phase04`
- `npm run eval:phase05`
- `npm run eval:ai`
- `npm run test:e2e`
- `npm run eval:cumulative`

Reports are written to `eval-reports/`, which is ignored by Git because reports are generated artifacts. Each report must include the phase, suite, scenario ids, pass/fail counts, metrics, privacy leak counts, a repro command, and redacted failure samples.

Golden scenarios live under `fixtures/`. Valid scenarios may intentionally contain malformed events when the scenario expectation lists those events as rejected.

## Golden Dataset Rules

- Use synthetic data by default.
- Keep scenario ids and event ids stable.
- Include a deterministic seed and frozen `now` timestamp.
- Define expected accepted event ids, rejected event indexes, duplicate ids, and private excluded chat ids.
- Add discovered bugs as regression scenarios.
- Never store real secrets or real personal message content in committed fixtures.
- Include secret-like and private-chat examples only as synthetic redaction tests.

## Cumulative Eval Rule

Phase 05 cumulative evals include Phase 00, Phase 01, Phase 02, Phase 03, Phase 04, and Phase 05 deterministic checks. `npm run eval:ai` covers Phase 04 AI-query rubric checks, and `npm run test:e2e` covers the dashboard shell/API workflow. Later phases must keep prior checks and add new cumulative checks rather than replacing them.

## Phase 01 Storage/Search Rules

- Ingestion stores only unique accepted event ids.
- Duplicate accepted events must not create duplicate current messages.
- Malformed events are rejected or quarantined without crashing ingestion.
- Message edits update projected current message text and search index contents.
- Message deletes mark projected messages deleted and remove them from search.
- Private excluded chats may be retained in local event/message storage, but they must not appear in search results or the search index.
- Search evals are deterministic exact-match cases over synthetic fixtures.

## Phase 02 Threading Rules

- Threading runs after accepted events are projected into message state.
- Duplicate events must not create duplicate thread assignments.
- Private excluded messages must not receive thread assignments.
- Deleted messages deactivate their thread assignment and can resolve a thread when no active messages remain.
- Direct chats may merge by same-chat temporal continuity plus sender continuity.
- Group and broadcast chats require stronger evidence such as quoted-message links or keyword overlap.
- Thread assignments must include deterministic reason codes and confidence.
- Thread-aware search must still apply active, non-private, non-deleted message boundaries.

## Phase 03 Scoring Rules

- Scoring is deterministic and implemented with pure helpers before persistence.
- Score rows are created only for active, visible messages and active, visible threads.
- Private excluded and deleted targets must not receive score rows.
- Attention queue queries currently return thread scores by default.
- Score reasons are reason codes only; they must not contain raw private message content.
- Frozen-clock stale/urgency decay is part of the golden behavior.
- Promotional/broadcast noise should remain below attention thresholds unless a future fixture explicitly says otherwise.

## Phase 04 AI-Query Rules

- AI-query is retrieval-first and local by default.
- The current answer generator is a deterministic local stub, not a remote model provider.
- Evidence packs are redacted before they are returned, logged, reported, or passed to the answer generator.
- Evidence sufficiency must pass before an answer is generated.
- Unsupported or private-only questions return `not enough evidence`.
- Citations must reference retrieved evidence message ids.
- Secret-like content must be redacted even when it appears in non-private visible messages.
- Secret-probe user questions are not echoed raw in prompt payloads.

## Phase 05 Dashboard/API Rules

- The dashboard consumes only the local privacy-filtered API.
- API responses must not expose raw event payloads, private excluded chats, or unredacted secret-like strings.
- Static dashboard assets must not contain synthetic private or secret fixture strings.
- E2E checks start the local server against seeded synthetic replay data.
- Dashboard run instructions live in `README.md`.
