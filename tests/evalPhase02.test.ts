import test from "node:test";
import assert from "node:assert/strict";
import { runPhase02Suite, runPhase00To02CumulativeSuite } from "../src/evals/phase02Suite";

test("phase02 eval suite passes", async () => {
  const report = await runPhase02Suite({
    suite: "phase02",
    reproCommand: "npm run eval:phase02"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.assignmentExactMatchRate, 1);
  assert.equal(report.metrics.rationaleCoverage, 1);
});

test("cumulative suite includes phases 00 through 02", async () => {
  const report = await runPhase00To02CumulativeSuite({
    reproCommand: "npm run eval:cumulative"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.priorFailed, 0);
  assert.equal(report.metrics.phase02Failed, 0);
});

