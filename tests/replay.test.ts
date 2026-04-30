import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { loadScenarioFixture } from "../src/fixtures/scenario";
import { replayScenario } from "../src/replay/replay";

test("replay utility separates accepted, rejected, and duplicate events", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase00", "whatsapp-adversarial.v1.json"));
  const result = await replayScenario(scenario);

  assert.deepEqual(
    result.accepted.map((event) => event.eventId),
    scenario.expectations.acceptedEventIds
  );
  assert.deepEqual(
    result.rejected.map((event) => event.index),
    scenario.expectations.rejectedEventIndexes
  );
  assert.deepEqual(result.duplicateEventIds, scenario.expectations.duplicateEventIds);
});

test("private excluded fixture events are labeled before later phases consume them", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase00", "whatsapp-adversarial.v1.json"));
  const result = await replayScenario(scenario);
  const privateEvents = result.accepted.filter((event) => event.chat.chatId === "chat-private-family");

  assert.equal(privateEvents.length, 1);
  assert.equal(privateEvents.every((event) => event.chat.isPrivateExcluded === true), true);
});

