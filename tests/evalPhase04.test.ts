import test from "node:test";
import assert from "node:assert/strict";
import {
  runPhase04AiEvalSuite,
  runPhase04Suite,
  runPhase00To04CumulativeSuite
} from "../src/evals/phase04Suite";

test("phase04 eval suite passes", async () => {
  const report = await runPhase04Suite({
    suite: "phase04",
    reproCommand: "npm run eval:phase04"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.evidenceExactMatchRate, 1);
  assert.equal(report.metrics.sufficiencyExactMatchRate, 1);
});

test("phase04 AI eval suite passes", async () => {
  const report = await runPhase04AiEvalSuite({
    suite: "ai",
    reproCommand: "npm run eval:ai"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.aiEvalPassRate, 1);
});

test("cumulative suite includes phases 00 through 04", async () => {
  const report = await runPhase00To04CumulativeSuite({
    reproCommand: "npm run eval:cumulative"
  });

  assert.equal(report.summary.failed, 0);
  assert.equal(report.metrics.priorFailed, 0);
  assert.equal(report.metrics.phase04Failed, 0);
});

