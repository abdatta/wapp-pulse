import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { validateInternalMessageEvent } from "../src/events/schema";
import { loadScenarioFixture, validateScenarioFixture } from "../src/fixtures/scenario";

test("valid phase00 fixture envelope loads", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase00", "whatsapp-adversarial.v1.json"));

  assert.equal(scenario.scenarioId, "phase00-whatsapp-adversarial-v1");
  assert.equal(scenario.events.length, 9);
});

test("invalid fixture envelope fails validation", async () => {
  const raw = await readFile(resolve(process.cwd(), "fixtures", "invalid", "phase00-missing-scenario-id.json"), "utf8");
  const result = validateScenarioFixture(JSON.parse(raw) as unknown);

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues.some((issue) => issue.path === "scenarioId"), true);
  }
});

test("phase00 fixture has one intentional malformed event", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase00", "whatsapp-adversarial.v1.json"));
  const validations = scenario.events.map((event) => validateInternalMessageEvent(event));

  assert.equal(validations.filter((result) => result.ok).length, 8);
  assert.equal(validations.filter((result) => !result.ok).length, 1);
});

