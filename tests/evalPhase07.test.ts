import test from "node:test";
import assert from "node:assert/strict";
import { runPhase00To07CumulativeSuite, runPhase07Suite } from "../src/evals/phase07Suite";

test("phase07 eval suite passes", async () => {
  const report = await runPhase07Suite({
    suite: "phase07",
    reproCommand: "npm run eval:phase07"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.groupStakeholders, 3);
});

test("cumulative suite includes phases 00 through 07", async () => {
  const report = await runPhase00To07CumulativeSuite({
    reproCommand: "npm run eval:cumulative"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.priorFailed, 0);
  assert.equal(report.metrics.phase07Failed, 0);
});
