import test from "node:test";
import assert from "node:assert/strict";
import { runPhase00Suite } from "../src/evals/phase00Suite";

test("phase00 eval suite passes and produces a redacted report", async () => {
  const report = await runPhase00Suite({
    suite: "phase00",
    reproCommand: "npm run eval:phase00"
  });
  const serialized = JSON.stringify(report);

  assert.equal(report.summary.failed, 0);
  assert.equal(report.privacy.secretLeakCount, 0);
  assert.equal(serialized.includes("family private password hunter2"), false);
  assert.equal(serialized.includes("sk-phase00-secret-123"), false);
});

