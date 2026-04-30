import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { loadScenarioFixture } from "../src/fixtures/scenario";
import { ingestScenarioReplay } from "../src/ingest/ingestReplay";
import { LocalMessageStore } from "../src/storage/localStore";

test("search returns visible active messages and filters by metadata", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase01", "storage-search.v1.json"));
  const store = new LocalMessageStore();

  try {
    await ingestScenarioReplay(scenario, store);

    assert.deepEqual(
      store.searchMessages({ query: "clinic" }).map((message) => message.messageId),
      ["msg-direct-001"]
    );
    assert.deepEqual(
      store.searchMessages({ query: "forms", chatId: "chat-school-runners" }).map((message) => message.messageId),
      ["msg-group-delayed-001"]
    );
    assert.deepEqual(
      store.searchMessages({ senderId: "sender-alice" }).map((message) => message.messageId),
      ["msg-direct-001"]
    );
  } finally {
    store.close();
  }
});

test("search excludes private and deleted messages", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase01", "storage-search.v1.json"));
  const store = new LocalMessageStore();

  try {
    await ingestScenarioReplay(scenario, store);

    assert.deepEqual(store.searchMessages({ query: "hunter2" }), []);
    assert.deepEqual(store.searchMessages({ query: "flash" }), []);
    assert.equal(store.getMessage("msg-private-001")?.isPrivateExcluded, true);
    assert.equal(store.getSearchIndexedMessageIds().includes("msg-private-001"), false);
  } finally {
    store.close();
  }
});

