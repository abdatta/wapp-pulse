# Phase 07: Privacy Controls, Identity, and Thread Stakeholders

## Phase Goal

Make the app safe and understandable for real personal data by adding explicit privacy controls, contact/group identity handling, and per-thread stakeholder views before any live WhatsApp connector is used.

## Why This Phase Exists

The final product must show contact names, group names, group messages, and who is involved in each thread. Users should not need to remember phone numbers or opaque ids. At the same time, names and group titles are sensitive personal data, so identity display and privacy policy must be designed before live ingestion.

## Implementation Tasks

- Add a local identity model for contacts, senders, groups, and aliases.
- Store stable ids internally but prefer human display names in API/dashboard/query outputs.
- Add contact and group display-name normalization with fallback labels when no safe name exists.
- Add user-visible chat privacy controls for include/exclude state.
- Set live-connector default to privacy-first manual inclusion: chats are not indexed, scored, queried, or displayed in intelligence surfaces until explicitly included.
- Keep synthetic/mock fixtures able to declare included/excluded chats deterministically.
- Add local data controls for reset, delete chat data, delete identity metadata, and raw event retention settings.
- Add a privacy audit report that explains which chats are included, excluded, indexed, scored, queryable, and visible.
- Add a thread stakeholder section to thread API/dashboard output.
- For each thread, show involved people by display name, the group name if applicable, message counts, latest activity, and who sent which visible messages.
- Ensure private excluded names, group names, aliases, and sender metadata do not leak through search, scores, AI-query, dashboard/API, logs, or eval reports.
- Document the privacy model and identity display rules.

## Out of Scope

- Real WhatsApp connection.
- Contact scraping or group member harvesting.
- Importing the user's full address book.
- Outbound messaging, auto-reply, or bulk actions.
- Advanced intelligence improvements beyond stakeholder display and privacy controls.

## Phase-Specific Evals

- Identity fixture replay with direct chats, group chats, renamed contacts, unknown senders, missing display names, duplicate sender ids, and private excluded chats.
- Privacy policy eval proving included chats enter derived surfaces and excluded chats do not.
- Stakeholder eval proving thread stakeholder sections show human names, group names, sender-message attribution, counts, and latest activity.
- Data control eval proving reset/delete/retention paths remove derived indexes and identity metadata as configured.
- Dashboard/API eval proving names are shown instead of phone numbers where names are available.
- Privacy leak eval covering contact names, group names, aliases, private message text, and secret-like strings.

## Incremental Evals That Test This Phase With Previous Phases

- Phase 00-06 cumulative evals must still pass.
- Search, threading, scoring, AI-query, and dashboard evals must pass with identity-enriched fixtures.
- Thread-aware search and AI-query citations must use visible names while retaining stable ids internally.
- Existing private-chat exclusion checks must expand to cover identity metadata leakage.

## Deterministic Tests Required

- Contact/group identity normalization tests.
- Privacy include/exclude policy tests.
- Stakeholder aggregation tests for direct and group threads.
- API shape tests for messages, threads, attention items, and AI-query citations.
- Dashboard E2E tests for privacy controls and thread stakeholder sections.
- Data reset/delete tests against storage and derived indexes.
- Regression tests proving phone-like ids are redacted or hidden when display names exist.

## AI-Based Evals Required

Only required if stakeholder summaries or natural-language privacy explanations are generated. If added, AI-evals must check grounding, name accuracy, private identity exclusion, and refusal when evidence is insufficient.

## Quality Threshold

- Zero private identity leakage.
- Zero private message leakage.
- 100% deterministic privacy and identity tests pass.
- Stakeholder sections are complete for golden direct and group threads.
- Dashboard/API outputs prefer display names over phone numbers whenever available.
- Existing cumulative and AI evals remain green.

## Verification Commands

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:phase07
npm run eval:ai
npm run eval:cumulative
```

## Expected Failure Modes

- Contact or group names leak from excluded chats.
- API returns phone numbers or opaque ids when display names are available.
- Group thread stakeholders omit senders or misattribute messages.
- Delete/reset controls remove message rows but leave derived search, scores, thread, or identity rows.
- AI-query citations expose hidden identities.
- Privacy defaults are unclear when moving from synthetic fixtures to live connector data.

## Done Criteria

- Privacy controls work on synthetic/mock data and are documented.
- Thread views include stakeholder sections with human names and sender attribution.
- Contact/group identity metadata is included in eval fixtures and privacy leak checks.
- Cumulative evals pass with no privacy regressions.

