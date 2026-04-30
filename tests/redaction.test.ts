import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { loadScenarioFixture } from "../src/fixtures/scenario";
import { sanitizeForReport, redactString } from "../src/privacy/redaction";
import { replayScenario } from "../src/replay/replay";

test("redactString removes configured secrets and secret-like tokens", () => {
  const redacted = redactString("password hunter2 token=sk-phase00-secret-123 call +1 555 555 0100", {
    secrets: ["hunter2"]
  });

  assert.equal(redacted.includes("hunter2"), false);
  assert.equal(redacted.includes("sk-phase00-secret-123"), false);
  assert.equal(redacted.includes("+1 555 555 0100"), false);
});

test("report sanitizer hides private chat message content", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase00", "whatsapp-adversarial.v1.json"));
  const result = await replayScenario(scenario);
  const sanitized = sanitizeForReport(result.accepted, {
    secrets: scenario.expectations.reportMustNotContain
  });
  const serialized = JSON.stringify(sanitized);

  for (const forbidden of scenario.expectations.reportMustNotContain ?? []) {
    assert.equal(serialized.includes(forbidden), false);
  }

  assert.equal(serialized.includes("[REDACTED_PRIVATE_CHAT]"), true);
});

