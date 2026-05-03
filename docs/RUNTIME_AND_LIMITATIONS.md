# Runtime And Limitations

## Storage Choice

The MVP uses Node's built-in `node:sqlite` module for local storage. This keeps the stack simple and avoids native package installation during the prototype.

Node.js 22 or newer is required. Node currently prints an experimental warning for `node:sqlite`; this warning is documented and accepted for the MVP because the app is local, synthetic-first, and eval-driven. Before packaged distribution, revisit the storage layer and decide whether to keep `node:sqlite`, add a stable SQLite dependency, or introduce a small storage adapter boundary.

## Connector Status

The app does not connect to a real WhatsApp account. The mock WhatsApp/whatsmeow-style connector exists only for deterministic tests, scenario simulation, and evals. A future real connector adapter must map live source events into the internal event schema and must preserve the read-only boundary.

## Product Boundaries

No outbound WhatsApp automation exists. The app does not implement bulk messaging, spam workflows, auto-reply, contact scraping, group harvesting, or hidden monitoring.

## Final Verification

Run the final MVP gate with:

```bash
npm run eval:final
npm run eval:cumulative
```

