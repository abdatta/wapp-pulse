import test from "node:test";
import assert from "node:assert/strict";
import { runPhase00To06CumulativeSuite, runPhase06Suite } from "../src/evals/phase06Suite";

test("phase06 final eval suite passes", async () => {
  const report = await runPhase06Suite({
    suite: "final",
    reproCommand: "npm run eval:final"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.insertedEvents, 260);
  assert.equal(report.metrics.rejectedEvents, 1);
});

test("cumulative suite includes phases 00 through 06", async () => {
  const report = await runPhase00To06CumulativeSuite({
    reproCommand: "npm run eval:cumulative"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.priorFailed, 0);
  assert.equal(report.metrics.phase06Failed, 0);
});
