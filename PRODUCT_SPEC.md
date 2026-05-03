# Product Spec

## Problem

People receive important WhatsApp messages across personal chats, group chats, family threads, work-adjacent conversations, school groups, appointment reminders, delivery updates, and noisy promotional chats. The signal is scattered, chronological, and easy to miss.

This product is a local-first WhatsApp intelligence app that helps a user stay on top of messages they have legitimately received. It ingests inbound message events, stores them locally, groups messages into evolving threads, scores attention priority, surfaces alerts, and makes the corpus searchable and AI-queryable.

The MVP must work without live WhatsApp access. It starts with deterministic synthetic replay and a mock WhatsApp/whatsmeow-style event source for development, tests, scenario simulation, and evals.

## Target User

The primary user is an individual who wants a private, searchable, local command center for incoming WhatsApp messages.

They may receive:

- Time-sensitive family or personal messages.
- Group messages with buried action items.
- Appointment, school, travel, delivery, or service updates.
- Work-adjacent messages that need follow-up.
- Promotional or low-value messages they want deprioritized.

The user values privacy, control, explainability, and local data boundaries over automation breadth.

## Core User Stories

- As a user, I can replay a synthetic message scenario and see messages ingested into local storage.
- As a user, I can search across my local message corpus by text, sender, chat, time range, and thread.
- As a user, I can see related messages grouped into evolving threads rather than only raw chronological chat logs.
- As a user, I can see contact names and group names instead of needing to remember phone numbers or opaque ids.
- As a user, I can open a thread and see its stakeholders: which people and groups are involved, who sent which messages, and who appears to need action.
- As a user, I can see which messages or threads need attention and why they were scored that way.
- As a user, I can exclude private chats from indexing, scoring, and AI-query flows.
- As a user, I can ask questions about my messages and receive evidence-backed answers with citations to local messages.
- As a user, I see "not enough evidence" when the corpus does not support an answer.
- As a developer, I can run deterministic fixtures and mock connector simulations without requiring live WhatsApp connectivity.
- As a future connector author, I can adapt real WhatsApp event sources into the internal event schema without changing the intelligence engine.

## Non-Goals

- No bulk messaging.
- No spam workflows.
- No auto-reply or outbound automation.
- No contact scraping.
- No group member harvesting.
- No hidden monitoring or bypass of user consent.
- No requirement for live WhatsApp connectivity in the MVP.
- No attempt to reverse engineer or depend on WhatsApp internals in core intelligence logic.
- No cloud-first storage requirement.
- No product feature that sends message contents to a remote model by default.

## Privacy and Safety Constraints

- The app is read-only for messages the user has legitimately received.
- Local-first storage is the default. Message contents, metadata, embeddings, scores, and eval outputs should remain local unless the user explicitly configures otherwise.
- Connector adapters define the data boundary. Core logic receives normalized events and must not depend on live connector libraries.
- Private-chat exclusion must happen before indexing, scoring, summarization, embeddings, AI-query, and dashboard display.
- Secrets, auth tokens, session material, phone numbers, and likely credentials must be redacted from logs, eval reports, and AI prompts.
- Eval fixtures must avoid real personal data unless explicitly placed in a local ignored directory by the user.
- AI-query outputs must cite evidence from local messages and say "not enough evidence" when unsupported.
- The dashboard must distinguish confidence and evidence from speculation.
- The app must not create outbound WhatsApp actions.

## Product Principles

- Local first: The system should be useful and testable with local data, local storage, and deterministic fixtures.
- Connector independent: Intelligence logic depends on the internal event schema, not whatsmeow, wacli, or any live WhatsApp connection.
- Evidence backed: Alerts, answers, and AI-generated outputs should explain what messages support them.
- Privacy by design: Exclusion, redaction, and explicit data boundaries are core behavior, not polish.
- Deterministic before generative: Prefer deterministic tests and rule-based baselines before adding AI behavior.
- Incremental correctness: Each phase must preserve previous phase behavior through cumulative evals.
- Read-only scope: The app helps the user understand inbound messages; it does not automate outbound messaging.

## MVP Definition

The MVP is complete when a user can:

- Run synthetic scenario replays and mock WhatsApp-like streams.
- Validate inbound event schemas and reject or quarantine malformed events.
- Store normalized messages locally.
- Search the message corpus with deterministic filters and text search.
- Group messages into evolving threads.
- Score message and thread urgency/importance with explainable reasons.
- View an attention queue and alerts in a minimal local dashboard.
- Query the local corpus with evidence-backed AI answers when AI-query is enabled.
- Exclude private chats from storage-derived indexes, scores, AI prompts, and display.
- Run phase-specific and cumulative evals with reports proving quality thresholds.

The MVP does not require a real WhatsApp connector.

## Future Scope

- Real WhatsApp connector adapter that maps approved live events into the internal schema.
- Contact, group, and alias identity controls that use names in visible surfaces while preserving stable internal ids.
- Thread stakeholder sections for direct and group conversations.
- Privacy controls for chat inclusion/exclusion, data reset/delete, and raw event retention.
- Richer thread classification using embeddings and model-assisted labeling.
- Thread categories and stakeholder-aware search/retrieval.
- Local embedding model support.
- User-configurable scoring rules and allowlists/blocklists.
- Calendar, tasks, or email integrations with explicit user permission.
- Cross-device encrypted sync.
- Export and archive flows.
- More advanced dashboard workflows for triage, filtering, and saved AI queries.

## Eval-Only Mocks vs Production Connectors

The mock WhatsApp/whatsmeow-style layer exists only for deterministic tests, scenario simulation, and end-to-end evals. It should simulate realistic inbound WhatsApp-like behavior, including duplicates, delayed delivery, group chats, personal chats, malformed events, edits, deletes, and reconnection replay.

Production code must treat the mock connector as one implementation of the connector interface, not as the system boundary. A future real connector adapter may use whatsmeow, wacli-style event streams, exports, or another approved source, but it must map source-specific events into the same internal event schema before core intelligence logic runs.

Core intelligence logic must never import or depend directly on whatsmeow, wacli, live sessions, QR login, phone auth, or transport-specific event types.
