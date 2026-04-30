import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { loadScenarioFixture } from "../src/fixtures/scenario";
import { ingestScenarioReplay } from "../src/ingest/ingestReplay";
import { LocalMessageStore } from "../src/storage/localStore";

test("local store initializes empty SQLite tables", () => {
  const store = new LocalMessageStore();

  try {
    assert.deepEqual(store.getCounts(), {
      events: 0,
      messages: 0,
      activeVisibleMessages: 0,
      searchIndexedMessages: 0,
      threads: 0,
      activeThreads: 0
    });
  } finally {
    store.close();
  }
});

test("scenario replay ingests idempotently and projects message state", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase01", "storage-search.v1.json"));
  const store = new LocalMessageStore();

  try {
    const result = await ingestScenarioReplay(scenario, store);

    assert.equal(result.insertedEventCount, 7);
    assert.equal(result.duplicateEventCount, 1);
    assert.equal(result.rejected.length, 1);
    assert.equal(store.getCounts().events, 7);
    assert.equal(store.getCounts().messages, 5);
    assert.equal(store.getMessage("msg-group-001")?.text, "Pickup moved to 4:45 today.");
    assert.equal(store.getMessage("msg-promo-001")?.deletedAt, "2026-04-30T15:22:00.000Z");
  } finally {
    store.close();
  }
});
