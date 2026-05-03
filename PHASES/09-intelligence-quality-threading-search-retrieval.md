# Phase 09: Intelligence Quality for Threading, Categories, Search, and Retrieval

## Phase Goal

Improve the usefulness of the app after privacy controls and real inbound ingestion are safe, focusing on better thread grouping, categorization, search/retrieval quality, and stakeholder-aware answers.

## Why This Phase Exists

Once real or real-shaped data can enter safely, the product value depends on whether threads, categories, attention, and AI-query actually match how people think about their conversations. Names, group names, and stakeholders should become core ranking and explanation signals.

## Implementation Tasks

- Improve thread classification for cross-message continuity, group-chat side conversations, quoted replies, sender continuity, and topic shifts.
- Add thread categories such as family, logistics, appointment, delivery, work-adjacent, school, finance/admin, social, and promotional/noise.
- Add stakeholder-aware thread summaries or structured thread facts when eval coverage exists.
- Improve search ranking with contact names, group names, aliases, thread titles, stakeholder names, recency, and score signals.
- Improve retrieval for AI-query using thread context, stakeholder sections, message evidence, and category filters.
- Add user correction hooks for thread/category mistakes if feasible.
- Add richer golden scenarios based on realistic direct and group conversations.
- Keep deterministic baselines and add model-assisted behavior only behind clear eval gates.

## Out of Scope

- New real connector capabilities.
- Outbound automation.
- Remote AI provider by default.
- Broad UI redesign unrelated to intelligence workflows.
- Calendar/task/email integrations.

## Phase-Specific Evals

- Thread precision/recall evals on richer direct and group scenarios.
- Category classification evals with per-category precision/recall thresholds.
- Search ranking evals for queries by person name, group name, topic, time, and action.
- Retrieval evals for stakeholder-aware questions such as "what did Priya ask me to do?" and "what did the school group decide about pickup?"
- AI-query evals for grounded stakeholder-aware answers and strict refusal.
- Regression evals for noisy promotional and unrelated group chatter.

## Incremental Evals That Test This Phase With Previous Phases

- Phase 00-08 cumulative evals must still pass.
- Privacy controls must remain intact when ranking by names and group names.
- Real-shaped adapter fixtures must still ingest and display stakeholder information correctly.
- AI-query must still return "not enough evidence" when a person, group, or thread lacks supporting messages.

## Deterministic Tests Required

- Thread assignment tests for topic splits and merges.
- Category classifier tests with stable fixtures.
- Search/retrieval ranking tests with expected ordered results.
- Stakeholder-aware retrieval tests.
- User correction tests if correction hooks are added.
- Privacy regression tests for name/group ranking features.

## AI-Based Evals Required

Required for any generated summaries, category explanations, or natural-language stakeholder answers.

Rubric dimensions:

- Groundedness.
- Citation accuracy.
- Stakeholder/name accuracy.
- Category usefulness.
- Refusal quality.
- Privacy.
- Concision and actionability.

## Quality Threshold

- Thread/category metrics improve against Phase 07/08 baselines without increasing privacy leakage.
- Search/retrieval ordered-result quality improves on golden scenarios.
- AI-query remains evidence-backed and refuses unsupported claims.
- Stakeholder names are accurate in answers and citations.
- Existing cumulative, dashboard, and connector adapter evals remain green.

## Verification Commands

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:phase09
npm run eval:ai
npm run eval:cumulative
```

## Expected Failure Modes

- Better retrieval increases private identity leakage risk.
- Category classifier overfits fixtures.
- Group threads merge unrelated side conversations.
- Search ranks messages by keyword match but ignores person/group intent.
- AI answers attribute a message to the wrong stakeholder.
- Model-generated summaries overstate decisions or invent consensus.

## Done Criteria

- Threading, categories, search, and retrieval quality improve on richer golden scenarios.
- Stakeholder-aware answers cite the right messages and people.
- Cumulative evals pass with no privacy, connector, or read-only regressions.

