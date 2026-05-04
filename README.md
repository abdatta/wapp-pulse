# Local WhatsApp Intelligence

A local-first, read-only WhatsApp intelligence prototype for organizing inbound messages from synthetic and mock WhatsApp-like event streams.

The project currently uses synthetic replay data only. It does not connect to a real WhatsApp account and does not send messages. No outbound WhatsApp automation exists in the MVP.

## Current Capabilities

- Synthetic scenario replay through the shared internal message event schema.
- Eval-only mock WhatsApp/whatsmeow-style connector simulation.
- Local SQLite storage, idempotent ingestion, message projection, and FTS search.
- Deterministic thread assignment and evolving thread state.
- Deterministic importance, urgency, stale decay, and attention queue scoring.
- Retrieval-first AI-query with evidence sufficiency checks, citations, redaction, and "not enough evidence" refusals.
- Contact/group identity projection, aliases, name-aware search, and thread stakeholder sections.
- Privacy controls for manual include/exclude, manual-pending future real connector chats, chat data deletion, and raw event retention.
- Privacy-filtered local API and minimal local dashboard.

## Run The Dashboard

```bash
npm install
npm start
```

Then open the printed local URL, usually:

```text
http://127.0.0.1:4173
```

The dashboard is seeded from synthetic fixtures and exposes messages, search, threads, the attention queue, and the local evidence-backed AI-query stub.

## Verification

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:phase07
npm run eval:final
npm run eval:ai
npm run eval:cumulative
```

Phase-specific evals are also available as `npm run eval:phase00` through `npm run eval:phase07`.

## Runtime And Storage Decision

The MVP currently keeps Node's built-in `node:sqlite` storage path instead of adding a native SQLite package. This keeps installation simple and avoids extra binary dependencies during the local-first prototype.

Runtime requirement: Node.js 22 or newer with `node:sqlite` available. Node prints an experimental warning for `node:sqlite`; this is acceptable for the MVP eval harness and local prototype, but it is a known packaging caveat. Before a packaged desktop release, revisit whether to keep `node:sqlite`, vendor a stable SQLite dependency, or add an abstraction that supports both.

## Privacy Boundary

Private excluded chats are omitted from search, threads, scores, attention queue, AI-query evidence, API responses, dashboard views, logs, prompt payloads, and eval reports. Secret-like strings are redacted before dashboard/API/query output.

Visible surfaces prefer contact names, group names, and user aliases over phone numbers or opaque ids. Thread stakeholder sections show involved visible people, group context, sender attribution, message counts, and latest activity.

Raw synthetic fixtures may include adversarial private or secret-like values only to prove redaction and exclusion behavior. Do not place real personal WhatsApp data in tracked fixtures.

## Connector Boundary

All inbound messages enter through a connector interface and map into the internal message event schema. Synthetic fixtures, mock connector evals, and a future real connector adapter must use the same schema before core intelligence logic runs.

The mock WhatsApp/whatsmeow-style connector is eval-only. A future real connector adapter may map live whatsmeow/wacli-style events into the internal schema, but live WhatsApp access is not required or implemented in this MVP.

## Known Limitations

- No real WhatsApp account connection.
- No encrypted-at-rest database yet.
- No remote model provider by default.
- No packaged desktop app.
- No user-managed retention or export workflow yet.
- Threading, scoring, and AI-query are deterministic baselines intended to be improved behind the existing eval gates.
