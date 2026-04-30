import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { loadScenarioFixture } from "../src/fixtures/scenario";
import { ingestScenarioReplay } from "../src/ingest/ingestReplay";
import { LocalMessageStore } from "../src/storage/localStore";

test("threading groups direct continuity and quoted group messages", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase02", "threading.v1.json"));
  const store = new LocalMessageStore();

  try {
    await ingestScenarioReplay(scenario, store);

    assert.equal(store.getThreadAssignment("msg-direct-001")?.threadId, "thread-msg-direct-001");
    assert.equal(store.getThreadAssignment("msg-direct-002")?.threadId, "thread-msg-direct-001");
    assert.equal(store.getThreadAssignment("msg-group-delayed-001")?.threadId, "thread-msg-group-001");
    assert.equal(
      store.getThreadAssignment("msg-group-delayed-001")?.assignmentReasons.includes("quoted_message"),
      true
    );
  } finally {
    store.close();
  }
});

test("threading avoids private messages and unrelated promotional over-merge", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase02", "threading.v1.json"));
  const store = new LocalMessageStore();

  try {
    await ingestScenarioReplay(scenario, store);

    assert.equal(store.getThreadAssignment("msg-private-001"), undefined);
    assert.equal(store.getThreadAssignment("msg-promo-002")?.threadId, "thread-msg-promo-002");
    assert.equal(store.getThreadAssignment("msg-promo-003")?.threadId, "thread-msg-promo-003");
    assert.equal(store.getThread("thread-msg-promo-001")?.status, "resolved");
  } finally {
    store.close();
  }
});

test("thread-aware search filters active visible messages", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase02", "threading.v1.json"));
  const store = new LocalMessageStore();

  try {
    await ingestScenarioReplay(scenario, store);

    assert.deepEqual(
      store.searchMessages({ threadId: "thread-msg-direct-001" }).map((message) => message.messageId),
      ["msg-direct-001", "msg-direct-002"]
    );
    assert.deepEqual(
      store.searchMessages({ query: "4:45", threadId: "thread-msg-group-001" }).map((message) => message.messageId),
      ["msg-group-001"]
    );
  } finally {
    store.close();
  }
});

