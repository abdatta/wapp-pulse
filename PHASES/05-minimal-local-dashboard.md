# Phase 05: Minimal Local Dashboard

## Phase Goal

Expose messages, search, threads, attention queue, and AI-query in a minimal local dashboard.

## Why This Phase Exists

The user needs a practical interface for triage and inspection. The dashboard should make the local-first, read-only, privacy-conscious product usable without adding unnecessary product breadth.

## Implementation Tasks

- Implement local server/API if needed.
- Define a minimal local API boundary before UI wiring.
- Ensure dashboard views consume the same privacy-filtered API paths covered by integration tests.
- Implement message list view.
- Implement search UI with filters.
- Implement thread detail view.
- Implement attention queue view.
- Implement AI-query UI if Phase 04 is enabled.
- Show privacy and read-only boundary indicators.
- Add E2E tests using synthetic replayed data.
- Add responsive layout checks for desktop and narrow viewports.

## Out of Scope

- Cloud deployment.
- User accounts.
- Mobile-native app.
- Real connector setup.
- Outbound WhatsApp actions.

## Phase-Specific Evals

- Replay-to-dashboard E2E flow.
- Replay-to-local-API integration flow.
- Search UI returns expected fixture messages.
- Thread view shows expected thread state.
- Attention queue shows expected ordering and reasons.
- AI-query UI shows citations and "not enough evidence" when applicable.
- Private excluded chats do not appear in UI or API responses.

## Incremental Evals That Include Previous Phases

- Full replay through connector, storage, search, threading, scoring, query, and dashboard.
- Existing deterministic and AI evals still pass.
- Dashboard E2E tests use the same golden fixtures as prior phases.

## Deterministic Tests Required

- API integration tests.
- Endpoint-level privacy tests for messages, threads, scores, attention queue, and AI-query responses.
- UI component tests where useful.
- E2E tests with seeded fixture database.
- Privacy boundary UI/API tests.
- Basic accessibility and responsive checks.

## AI-Based Evals Required

Required only for AI-generated content displayed in the dashboard. Reuse Phase 04 AI-evals and add UI-level checks that generated answers display citations and refusal states.

## Quality Threshold

- E2E tests pass.
- API integration tests and E2E tests show no private excluded chats appear in UI or API responses.
- Search, thread, attention, and AI-query flows remain consistent with backend evals.
- No regressions in cumulative Phase 00-04 evals.

## Verification Commands

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:phase05
npm run eval:cumulative
```

## Expected Failure Modes

- UI calls an endpoint that bypasses privacy filters.
- API endpoint returns a wider shape than the UI expects and leaks private/raw fields.
- Dashboard displays stale thread or score state.
- Search filters disagree with backend evals.
- AI citations are hidden or disconnected from evidence.
- Layout becomes unusable on narrow viewports.

## Done Criteria

- Phase 05 evals pass.
- Cumulative Phase 00-05 evals pass.
- Dashboard local run instructions are documented.
- `ENGINEERING_LOG.md` is updated with final results and the proceed/repeat decision.
