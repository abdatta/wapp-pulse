import test from "node:test";
import assert from "node:assert/strict";
import { runPhase03Suite, runPhase00To03CumulativeSuite } from "../src/evals/phase03Suite";

test("phase03 eval suite passes", async () => {
  const report = await runPhase03Suite({
    suite: "phase03",
    reproCommand: "npm run eval:phase03"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.reasonCoverage, 1);
  assert.equal(report.metrics.attentionQueueExactMatchRate, 1);
});

test("cumulative suite includes phases 00 through 03", async () => {
  const report = await runPhase00To03CumulativeSuite({
    reproCommand: "npm run eval:cumulative"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.priorFailed, 0);
  assert.equal(report.metrics.phase03Failed, 0);
});

