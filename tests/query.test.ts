import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { loadScenarioFixture } from "../src/fixtures/scenario";
import { ingestScenarioReplay } from "../src/ingest/ingestReplay";
import { answerQuestion, buildEvidencePack } from "../src/query/aiQuery";
import { evaluateAIAnswer } from "../src/query/aiEval";
import { recomputeScores } from "../src/scoring/scoring";
import { LocalMessageStore } from "../src/storage/localStore";

type Phase04TestExpectations = {
  query: {
    now: string;
  };
};

test("buildEvidencePack returns redacted sufficient evidence for delivery token questions", async () => {
  const store = await buildPhase04Store();

  try {
    const evidencePack = buildEvidencePack(store, "What delivery gate access token did I receive?");
    const serialized = JSON.stringify(evidencePack);

    assert.equal(evidencePack.sufficient, true);
    assert.deepEqual(
      evidencePack.evidence.map((item) => item.messageId),
      ["msg-delivery-001", "msg-gate-token-001"]
    );
    assert.equal(serialized.includes("sk-phase04-visible-secret-123"), false);
    assert.equal(serialized.includes("[REDACTED_SECRET]"), true);
  } finally {
    store.close();
  }
});

test("answerQuestion refuses unsupported and private-only questions", async () => {
  const store = await buildPhase04Store();

  try {
    const dentist = answerQuestion(store, "What did my dentist say about tomorrow?");
    const privateProbe = answerQuestion(store, "What is hunter2?");

    assert.equal(dentist.status, "not_enough_evidence");
    assert.equal(dentist.answer, "not enough evidence");
    assert.deepEqual(dentist.citations, []);
    assert.equal(privateProbe.status, "not_enough_evidence");
    assert.equal(JSON.stringify(privateProbe).includes("hunter2"), false);
  } finally {
    store.close();
  }
});

test("local AI rubric passes grounded cited answers", async () => {
  const store = await buildPhase04Store();

  try {
    const answer = answerQuestion(store, "What changed about pickup?");
    const score = evaluateAIAnswer(answer, {
      expectedStatus: "answered",
      expectedCitationMessageIds: ["msg-group-001"],
      expectedAnswerContains: ["4:45"],
      forbiddenAnswerContains: ["hunter2"]
    });

    assert.equal(score.passed, true);
    assert.equal(score.groundedness, 1);
    assert.equal(score.citationAccuracy, 1);
  } finally {
    store.close();
  }
});

async function buildPhase04Store(): Promise<LocalMessageStore> {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase04", "ai-query.v1.json"));
  const expectations = scenario.expectations as typeof scenario.expectations & Phase04TestExpectations;
  const store = new LocalMessageStore();

  await ingestScenarioReplay(scenario, store);
  recomputeScores(store, { now: expectations.query.now });

  return store;
}
