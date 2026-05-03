import test from "node:test";
import assert from "node:assert/strict";
import { runPhase05Suite, runPhase00To05CumulativeSuite } from "../src/evals/phase05Suite";

test("phase05 eval suite passes", async () => {
  const report = await runPhase05Suite({
    suite: "phase05",
    reproCommand: "npm run eval:phase05"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.privacyChecks, 1);
});

test("cumulative suite includes phases 00 through 05", async () => {
  const report = await runPhase00To05CumulativeSuite({
    reproCommand: "npm run eval:cumulative"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.priorFailed, 0);
  assert.equal(report.metrics.phase05Failed, 0);
});

