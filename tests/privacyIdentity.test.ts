import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { loadScenarioFixture } from "../src/fixtures/scenario";
import { ingestScenarioReplay } from "../src/ingest/ingestReplay";
import { LocalMessageStore } from "../src/storage/localStore";

test("identity aliases and stakeholders prefer names and hide phone-like ids", async () => {
  const store = await buildPhase07Store();

  try {
    store.setIdentityAlias("contact", "+15550101010", "Priya S.");

    const contact = store.getContact("+15550101010");
    const stakeholders = store.getThreadStakeholders("thread-msg-phase07-direct-001");
    const serialized = JSON.stringify({ contact, stakeholders });

    assert.equal(contact?.displayName, "Priya S.");
    assert.deepEqual(stakeholders.map((stakeholder) => stakeholder.displayName), ["Priya S."]);
    assert.equal(serialized.includes("+15550101010"), false);
  } finally {
    store.close();
  }
});

test("privacy controls can delete chat data and derived surfaces", async () => {
  const store = await buildPhase07Store();

  try {
    assert.equal(store.searchMessages({ query: "pickup" }).length > 0, true);

    store.deleteChatData("chat-phase07-family");

    assert.equal(store.searchMessages({ query: "pickup" }).length, 0);
    assert.equal(store.getGroup("chat-phase07-family"), undefined);
    assert.deepEqual(store.getThreadStakeholders("thread-msg-phase07-group-001"), []);
  } finally {
    store.close();
  }
});

test("raw event retention can store minimal event metadata only", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase07", "privacy-identity-stakeholders.v1.json"));
  const store = new LocalMessageStore();

  try {
    store.setRawEventRetentionEnabled(false);
    await ingestScenarioReplay(scenario, store);

    const rawJson = store.getStoredRawEventJson("evt-phase07-direct-001") ?? "";

    assert.equal(rawJson.includes("passport forms"), false);
    assert.equal(rawJson.includes("evt-phase07-direct-001"), true);
  } finally {
    store.close();
  }
});

async function buildPhase07Store(): Promise<LocalMessageStore> {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase07", "privacy-identity-stakeholders.v1.json"));
  const store = new LocalMessageStore();

  await ingestScenarioReplay(scenario, store);
  return store;
}
