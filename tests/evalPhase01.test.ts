import test from "node:test";
import assert from "node:assert/strict";
import { runPhase01Suite, runPhase00And01CumulativeSuite } from "../src/evals/phase01Suite";

test("phase01 eval suite passes", async () => {
  const report = await runPhase01Suite({
    suite: "phase01",
    reproCommand: "npm run eval:phase01"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.searchExactMatchRate, 1);
});

test("cumulative suite includes phase00 and phase01", async () => {
  const report = await runPhase00And01CumulativeSuite({
    reproCommand: "npm run eval:cumulative"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.phase00Failed, 0);
  assert.equal(report.metrics.phase01Failed, 0);
});

