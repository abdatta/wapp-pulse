# Architecture

## System Components

- Connector interface: Accepts inbound events from replay fixtures, mock WhatsApp-like streams, or future real adapters.
- Event normalizer: Validates raw connector events and maps them to the internal message event schema.
- Privacy gate: Applies private-chat exclusion, secret redaction, and log-safe transformations.
- Local event store: Persists normalized message events and processing metadata.
- Message index: Supports text search, metadata filters, deduplication, and message lookup.
- Identity directory: Stores local contact, sender, group, participant, and alias metadata for display names and stakeholder views.
- Thread engine: Maintains evolving thread state across chats and time.
- Stakeholder engine: Derives thread participants, sender attribution, group context, message counts, and latest activity from visible messages.
- Scoring engine: Scores importance, urgency, confidence, and reasons.
- Attention queue: Surfaces actionable messages and threads.
- AI-query service: Retrieves evidence and generates grounded answers when enabled.
- Eval harness: Replays deterministic scenarios, runs assertions, and emits reports.
- Minimal local dashboard: Provides a local UI over messages, threads, search, and attention queue.

## Data Flow

1. A connector emits raw inbound events.
2. The event normalizer validates and maps each event into the internal schema.
3. The privacy gate excludes private chats and redacts secrets for logs and model-facing payloads.
4. Accepted events are written to the local event store.
5. Identity projection updates contact, sender, participant, group, and alias metadata.
6. Indexers update search structures.
7. The thread engine updates thread state.
8. The stakeholder engine updates thread participant and sender-attribution views.
9. The scoring engine updates message, thread, and attention scores.
10. The dashboard and query APIs read from local storage and derived indexes.
11. Eval runners execute the same flow using synthetic fixtures and mock connector streams.

Core intelligence logic begins after step 2 and uses only internal schemas.

## Message/Event Schema

All connectors, fixtures, mocks, and future adapters should map into the same internal schema.

```ts
type MessageEventType =
  | "message.created"
  | "message.edited"
  | "message.deleted"
  | "message.reaction"
  | "delivery.received"
  | "connector.replay_marker";

type ChatKind = "direct" | "group" | "broadcast" | "unknown";

type InternalMessageEvent = {
  eventId: string;
  eventType: MessageEventType;
  connectorName: string;
  connectorEventId?: string;
  source: "synthetic-fixture" | "mock-whatsapp" | "future-real-adapter";
  occurredAt: string;
  receivedAt: string;
  chat: {
    chatId: string;
    kind: ChatKind;
    displayName?: string;
    isPrivateExcluded?: boolean;
  };
  sender?: {
    senderId: string;
    displayName?: string;
    isUser?: boolean;
  };
  message?: {
    messageId: string;
    text?: string;
    mediaKind?: "none" | "image" | "audio" | "video" | "document" | "sticker" | "unknown";
    quotedMessageId?: string;
    editedMessageId?: string;
    deletedMessageId?: string;
  };
  raw?: unknown;
  schemaVersion: number;
};
```

Required schema behavior:

- `eventId` is the local idempotency key.
- `connectorEventId` preserves source identity when available.
- `occurredAt` reflects message time; `receivedAt` reflects local ingestion time.
- `raw` may be stored only when allowed by privacy settings and must be excluded from AI prompts by default.
- Malformed events are rejected or quarantined with redacted diagnostics.
- Contact names, group names, sender display names, and aliases are personal metadata. Visible surfaces should prefer names over phone-like ids when names are available, but private excluded identity metadata must be filtered and redacted like message content.

## Identity and Stakeholder Model

The product should keep stable ids internally while showing human names in user-facing surfaces.

Suggested entities:

- `contacts`: stable contact/sender ids, display names, user aliases, phone-like ids when present, privacy status, last seen time.
- `groups`: stable group chat ids, group display names, privacy status, last seen time.
- `group_participants`: group id, participant/sender id, display name in that group, last seen time.
- `identity_aliases`: user-managed display aliases for contacts or groups.
- `thread_stakeholders`: derived thread id, stakeholder id, display name, role, message count, last message time, and evidence message ids.

Display rules:

- Prefer user alias, then connector-provided contact/group display name, then safe fallback label.
- Do not show phone numbers or opaque ids when a display name is available.
- Do not expose private excluded contact names, group names, participant names, aliases, or phone-like ids in search, scores, AI-query, API, dashboard, logs, or eval reports.
- AI-query citations should include stable ids internally and user-friendly names externally when allowed.
- Thread views should include a stakeholder section showing involved people, group context, sender-message attribution, message counts, and latest activity.

## Connector Abstraction

The connector interface is the only inbound boundary.

```ts
type Connector = {
  name: string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  subscribe(handler: (event: InternalMessageEvent) => Promise<void>): Promise<void>;
  replay?(options: ReplayOptions): AsyncIterable<InternalMessageEvent>;
};
```

Design rules:

- Product services consume `InternalMessageEvent`, not connector-specific event types.
- Connectors own source-specific mapping and validation-adjacent parsing.
- Core services must not import whatsmeow, wacli, or live WhatsApp packages.
- Connectors must expose deterministic replay controls for tests when possible.
- Connectors must tag their source and connector name for auditability.

## Mock WhatsApp/Whatsmeow-Style Event Source

The mock connector simulates realistic inbound WhatsApp-like event streams for tests and evals. It is not a production connector.

It should support:

- Direct chats and group chats.
- Sender metadata and group participant metadata.
- Stable synthetic ids.
- Deterministic timestamps.
- Duplicate events and idempotency checks.
- Malformed events and schema rejection paths.
- Noisy promotional chats.
- Delayed and out-of-order events.
- Edited and deleted messages.
- Reconnection-like replay behavior.
- Rate and burst patterns.
- Private-chat exclusion scenarios.

The mock source should emit the internal schema directly or pass through the same normalization path as future adapters, depending on the eval target.

## Future Real WhatsApp Connector Adapter

A future real adapter may consume an approved live source such as whatsmeow or a wacli-style event stream. It must:

- Translate raw source events into `InternalMessageEvent`.
- Keep live auth/session details outside core logic.
- Respect read-only scope.
- Avoid exposing contact scraping or outbound automation APIs.
- Use the same idempotency and privacy rules as synthetic and mock sources.
- Have connector-specific tests that prove mapping behavior without requiring core changes.

## Synthetic Message Replay Flow

Synthetic fixtures are versioned scenario files that describe message streams and expected outcomes. Replay utilities should:

- Load fixtures.
- Validate schema.
- Emit events in deterministic order or configured adversarial order.
- Simulate time progression.
- Optionally inject duplicates, delays, edits, deletes, and malformed events.
- Produce eval reports with pass/fail details.

Synthetic replay is the primary development path until a real connector exists.

## Local Storage Strategy

Use a simple local SQLite database for MVP storage.

Suggested tables:

- `events`: normalized events with idempotency keys and processing status.
- `messages`: current message state derived from events.
- `message_versions`: edit/delete history when useful.
- `chats`: chat metadata and privacy flags.
- `senders`: sender metadata.
- `contacts`: contact/sender display metadata and local aliases.
- `groups`: group chat display metadata and privacy status.
- `group_participants`: per-group participant identity metadata.
- `threads`: evolving thread records.
- `thread_messages`: message-to-thread assignments.
- `thread_stakeholders`: derived stakeholder state for each thread.
- `scores`: importance, urgency, confidence, and reasons.
- `search_index`: SQLite FTS5 virtual table or equivalent index.
- `eval_runs`: local eval report metadata.

Storage rules:

- Keep source data local by default.
- Encrypt-at-rest can be future scope, but schema should not prevent it.
- Do not store secrets in logs.
- Private excluded chats should not be indexed, scored, summarized, embedded, or shown.
- Private excluded contact/group identity metadata should not appear in derived indexes, stakeholder rows, AI-query payloads, dashboard/API payloads, or eval reports.

## Thread Model

A thread is an evolving cluster of related messages that may span one chat or remain within a single chat depending on evidence.

Thread state should include:

- `threadId`
- title or label
- member chat ids
- message ids
- last activity time
- status: active, quiet, resolved, stale
- confidence
- rationale
- extracted action hints

Thread stakeholder state should include:

- participant/contact display names
- group display names when a thread comes from a group
- sender attribution for each visible message
- message counts per stakeholder
- latest activity per stakeholder
- role hints such as requester, responder, mentioned, or observer when deterministically supported

Initial classification can be deterministic:

- Same chat and temporal proximity.
- Reply or quoted-message relationships.
- Shared keywords/entities.
- Sender continuity.
- Explicit action terms such as "need", "can you", "deadline", "today", "urgent".

Later phases can add embedding or model-assisted classification, but deterministic baselines must remain testable.

## Importance/Urgency Scoring Approach

Scoring should be explainable and conservative.

Inputs:

- Sender and chat metadata.
- Contact names, group names, stakeholder roles, and sender/message attribution when allowed by privacy controls.
- Private exclusion status.
- Time sensitivity terms.
- Direct asks and obligations.
- Dates, times, deadlines, reminders.
- Mentions of the user.
- Thread activity and recency.
- Negative signals from noisy promotional chats.
- Frozen-clock staleness and urgency decay rules.

Outputs:

- Importance score.
- Urgency score.
- Combined attention score.
- Confidence.
- Reason codes and short explanations.

The MVP can use deterministic rules with fixture-backed thresholds. AI-assisted scoring can be future scope and must be separately evaluated.

Scoring outputs should be built from pure, testable helpers where practical. If storage orchestration grows too large, scoring should be extracted out of the local store rather than adding more unrelated behavior to one class.

## Search and AI-Query Approach

Search should start deterministic:

- Full-text search over message text.
- Filters by chat, sender, date/time, thread, event type, and score.
- Filters and ranking by contact display name, group name, alias, stakeholder, category, and thread title.
- Exact message lookup by ids.

AI-query should be retrieval-first:

1. Parse the user question.
2. Retrieve relevant local messages and thread context.
3. Retrieve allowed identity/stakeholder context such as contact names, group names, sender attribution, and thread stakeholders.
4. Apply private-chat exclusion and redaction.
5. Check whether the retrieved evidence is sufficient for the requested claim.
6. Generate an answer using only sufficient retrieved evidence.
7. Return citations to message ids, timestamps, chats, and allowed stakeholder names.
8. Return "not enough evidence" when retrieval does not support an answer.

AI-query behavior must be evaluated with deterministic retrieval checks and AI-based rubric scoring for answer quality, grounding, and usefulness.

Redaction should happen before evidence packs are returned, prompts are constructed, provider calls are made, logs are written, reports are emitted, or API payloads are returned. Sanitizing only at the final provider boundary is not enough.

## Eval Harness Architecture

The eval harness should be a first-class package area, not an afterthought.

It should include:

- Scenario fixture loader.
- Mock connector runner.
- Replay runner.
- Deterministic assertion library.
- AI-eval runner for subjective outputs.
- Report writer.
- Golden dataset conventions.
- Cumulative eval suites by phase.

Reports should include:

- Scenario id.
- Phase id.
- Git commit when available.
- Connector mode.
- Passed/failed assertions.
- Metrics.
- AI-eval rubric scores when applicable.
- Repro command.
- Redacted failure samples.

## Deterministic Test Architecture

Deterministic tests should cover:

- Schema validation.
- Connector replay behavior.
- Idempotency and duplicate handling.
- Storage writes and derived message state.
- Search correctness.
- Thread classification.
- Score thresholds and explanations.
- Private-chat exclusion.
- Malformed event handling.
- Cumulative regression behavior.

Use stable fixtures, frozen clocks, seeded randomization, and local-only storage.

## AI-Eval Architecture for Model-Generated Outputs

AI-evals apply only where deterministic assertions are insufficient, such as:

- Thread summaries.
- Natural-language answers.
- Explanation usefulness.
- Groundedness of AI-query answers.

Each AI-eval should define:

- Stable input scenario.
- Allowed evidence set.
- Expected answer facts.
- Disallowed hallucinations.
- Rubric dimensions.
- Minimum pass threshold.
- Model and prompt version.
- Redacted output samples.

AI-evals never replace deterministic tests. A phase with AI behavior must pass both deterministic gates and AI rubric gates.

## Privacy Boundaries

Privacy boundaries are enforced at multiple layers:

- Connector boundary: no outbound automation APIs in MVP.
- Normalization boundary: reject malformed or overbroad event payloads.
- Privacy gate: exclude private chats before derived processing.
- Storage boundary: avoid unnecessary raw payload retention.
- Log boundary: redact phone numbers, auth tokens, secrets, and message-like credentials.
- AI boundary: only redacted, retrieved evidence enters prompts.
- API boundary: local dashboard endpoints must return already-filtered data shapes rather than relying on UI components to hide private fields.
- Eval boundary: synthetic data by default.

## Failure Modes

- Duplicate events create duplicate messages.
- Reconnection replay reorders messages.
- Delayed events alter thread state.
- Malformed events crash ingestion.
- Private messages leak into search or AI prompts.
- Private contact names, group names, aliases, or phone-like ids leak into stakeholder views or AI prompts.
- Visible surfaces show phone numbers or opaque ids even when names are available.
- Group messages lose sender attribution.
- Promotional noise dominates attention scoring.
- Thread classification merges unrelated conversations.
- AI-query answers unsupported claims.
- Search misses edited messages or includes deleted content incorrectly.
- Eval fixtures drift from production schema.
- Logs include secrets or sensitive identifiers.

Each phase should add tests that expose the failure modes it is most likely to introduce.

## Future Production Considerations

- Real connector operational hardening.
- Encrypted local database.
- Backup and restore.
- User-managed retention policies.
- Contact/group identity controls and alias management.
- Thread stakeholder views for group and direct conversations.
- Local model support for embeddings and summaries.
- Explicit consent flows for any remote AI provider.
- Observability with privacy-preserving logs.
- Data export and deletion.
- Packaging for local desktop use.
- Decide whether the experimental `node:sqlite` runtime remains acceptable for the MVP package or should be replaced with a stable SQLite dependency before final packaging.
- Security review of connector credentials and storage.
