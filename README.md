# Local WhatsApp Intelligence

A local-first, read-only WhatsApp intelligence prototype for organizing inbound messages from synthetic/mock WhatsApp-like event streams.

The project currently uses synthetic replay data only. It does not connect to a real WhatsApp account and does not send messages.

## Run The Dashboard

```bash
npm install
npm start
```

Then open the printed local URL, usually:

```text
http://127.0.0.1:4173
```

The dashboard is seeded from synthetic fixtures and exposes:

- Messages
- Search
- Threads
- Attention queue
- Evidence-backed local AI-query stub

## Verification

```bash
npm run typecheck
npm test
npm run test:e2e
npm run eval:phase05
npm run eval:ai
npm run eval:cumulative
```

## Privacy Boundary

Private excluded chats are omitted from search, threads, scores, attention queue, AI-query evidence, API responses, dashboard views, logs, and eval reports. Secret-like strings are redacted before dashboard/API/query output.

