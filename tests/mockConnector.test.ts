import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { MockWhatsAppConnector } from "../src/connectors/mockWhatsApp";
import { loadScenarioFixture } from "../src/fixtures/scenario";

test("mock connector replay is deterministic for the same seed", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase00", "whatsapp-adversarial.v1.json"));
  const connector = new MockWhatsAppConnector(scenario);

  const first = [];
  for await (const event of connector.replay({ shuffle: true, seed: scenario.seed })) {
    first.push(event);
  }

  const second = [];
  for await (const event of connector.replay({ shuffle: true, seed: scenario.seed })) {
    second.push(event);
  }

  assert.deepEqual(first, second);
});

test("mock connector can simulate reconnection replay", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase00", "whatsapp-adversarial.v1.json"));
  const connector = new MockWhatsAppConnector(scenario);
  const events = [];

  for await (const event of connector.replay({ includeReconnectReplay: true, reconnectReplayCount: 2 })) {
    events.push(event);
  }

  assert.equal(events.length, 11);
  assert.deepEqual(events[0], events[9]);
  assert.deepEqual(events[1], events[10]);
});

test("mock connector subscriber receives replayed events", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase00", "whatsapp-adversarial.v1.json"));
  const connector = new MockWhatsAppConnector(scenario);
  const received = [];

  await connector.connect();
  await connector.subscribe((event) => {
    received.push(event);
  });
  await connector.emitAll();
  await connector.disconnect();

  assert.equal(received.length, scenario.events.length);
});

