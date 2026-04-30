# Eval Conventions

Phase evals are implemented as TypeScript runners under `src/evals/` and invoked through npm scripts.

Required commands:

- `npm run eval:phase00`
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

Phase 00 cumulative evals currently equal Phase 00 evals. Later phases must keep Phase 00 checks and add new cumulative checks rather than replacing them.

