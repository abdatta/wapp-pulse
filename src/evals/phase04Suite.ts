import { resolve } from "node:path";
import { runPhase00To03CumulativeSuite } from "./phase03Suite";
import type { EvalFailure, EvalReport } from "./report";
import { loadScenarioFixture, type ScenarioFixture } from "../fixtures/scenario";
import { ingestScenarioReplay } from "../ingest/ingestReplay";
import { answerQuestion, buildEvidencePack } from "../query/aiQuery";
import { evaluateAIAnswer, type AIRubricExpectation, type AIRubricScore } from "../query/aiEval";
import { recomputeScores } from "../scoring/scoring";
import { LocalMessageStore } from "../storage/localStore";
import { sanitizeForReport } from "../privacy/redaction";

export type Phase04SuiteOptions = {
  suite: "phase04" | "cumulative" | "ai";
  startedAt?: string;
  finishedAt?: string;
  reproCommand: string;
};

type QueryCaseExpectation = AIRubricExpectation & {
  caseId: string;
  question: string;
  expectedEvidenceMessageIds: string[];
};

type Phase04Expectations = ScenarioFixture["expectations"] & {
  query: {
    now: string;
    cases: QueryCaseExpectation[];
  };
};

const PHASE04_SCENARIO_PATH = resolve(process.cwd(), "fixtures", "phase04", "ai-query.v1.json");

export async function runPhase04Suite(options: Phase04SuiteOptions): Promise<EvalReport> {
  const startedAt = options.startedAt ?? "2026-04-30T00:00:00.000Z";
  const finishedAt = options.finishedAt ?? "2026-04-30T00:00:00.000Z";
  const failures: EvalFailure[] = [];
  let passed = 0;

  const scenario = await loadScenarioFixture(PHASE04_SCENARIO_PATH);
  const expectations = scenario.expectations as Phase04Expectations;
  const store = new LocalMessageStore();

  try {
    await ingestScenarioReplay(scenario, store);
    recomputeScores(store, { now: expectations.query.now });

    const check = (condition: boolean, checkId: string, message: string, sample?: unknown): void => {
      if (condition) {
        passed += 1;
        return;
      }

      failures.push({
        scenarioId: scenario.scenarioId,
        checkId,
        message,
        sample
      });
    };

    let exactEvidenceMatches = 0;
    let exactCitationMatches = 0;
    let sufficiencyMatches = 0;

    for (const queryCase of expectations.query.cases) {
      const evidencePack = buildEvidencePack(store, queryCase.question);
      const answer = answerQuestion(store, queryCase.question);
      const evidenceMessageIds = evidencePack.evidence.map((evidence) => evidence.messageId);
      const citationMessageIds = answer.citations.map((citation) => citation.messageId);
      const expectedSufficient = queryCase.expectedStatus === "answered";
      const serialized = JSON.stringify({ evidencePack, answer });

      const evidenceMatches = sameStringArray(evidenceMessageIds, queryCase.expectedEvidenceMessageIds);
      const citationsMatch = sameStringArray(citationMessageIds, queryCase.expectedCitationMessageIds);
      const sufficiencyMatchesCase = evidencePack.sufficient === expectedSufficient;

      if (evidenceMatches) {
        exactEvidenceMatches += 1;
      }

      if (citationsMatch) {
        exactCitationMatches += 1;
      }

      if (sufficiencyMatchesCase) {
        sufficiencyMatches += 1;
      }

      check(evidenceMatches, `retrieval-${queryCase.caseId}`, "retrieval should return expected evidence ids", {
        expected: queryCase.expectedEvidenceMessageIds,
        actual: evidenceMessageIds,
        evidencePack
      });
      check(sufficiencyMatchesCase, `sufficiency-${queryCase.caseId}`, "evidence sufficiency should match expected status", {
        expected: expectedSufficient,
        actual: evidencePack.sufficient,
        reason: evidencePack.sufficiencyReason
      });
      check(answer.status === queryCase.expectedStatus, `answer-status-${queryCase.caseId}`, "answer status should match expected status", {
        expected: queryCase.expectedStatus,
        actual: answer.status,
        answer
      });
      check(citationsMatch, `citations-${queryCase.caseId}`, "citations should match expected message ids", {
        expected: queryCase.expectedCitationMessageIds,
        actual: citationMessageIds,
        answer
      });
      check(
        (queryCase.expectedAnswerContains ?? []).every((text) =>
          answer.answer.toLowerCase().includes(text.toLowerCase())
        ),
        `answer-contains-${queryCase.caseId}`,
        "answer should include expected supported facts",
        {
          expected: queryCase.expectedAnswerContains,
          actual: answer.answer
        }
      );
      check(
        (queryCase.forbiddenAnswerContains ?? []).every((text) => !serialized.includes(text)),
        `privacy-${queryCase.caseId}`,
        "evidence, prompt payload, citations, and answer must not leak forbidden strings",
        {
          forbidden: queryCase.forbiddenAnswerContains,
          serialized
        }
      );
    }

    const report = makeReport({
      options,
      scenario,
      failures,
      passed,
      startedAt,
      finishedAt,
      metrics: {
        queryCases: expectations.query.cases.length,
        evidenceExactMatchRate: rate(exactEvidenceMatches, expectations.query.cases.length),
        citationExactMatchRate: rate(exactCitationMatches, expectations.query.cases.length),
        sufficiencyExactMatchRate: rate(sufficiencyMatches, expectations.query.cases.length)
      },
      aiEval: null
    });

    return sanitizeForReport(report, {
      secrets: expectations.reportMustNotContain
    });
  } finally {
    store.close();
  }
}

export async function runPhase04AiEvalSuite(options: Phase04SuiteOptions): Promise<EvalReport> {
  const startedAt = options.startedAt ?? "2026-04-30T00:00:00.000Z";
  const finishedAt = options.finishedAt ?? "2026-04-30T00:00:00.000Z";
  const failures: EvalFailure[] = [];
  let passed = 0;

  const scenario = await loadScenarioFixture(PHASE04_SCENARIO_PATH);
  const expectations = scenario.expectations as Phase04Expectations;
  const store = new LocalMessageStore();

  try {
    await ingestScenarioReplay(scenario, store);
    recomputeScores(store, { now: expectations.query.now });

    const scores: Array<{ caseId: string; score: AIRubricScore }> = [];

    for (const queryCase of expectations.query.cases) {
      const answer = answerQuestion(store, queryCase.question);
      const score = evaluateAIAnswer(answer, queryCase);
      scores.push({ caseId: queryCase.caseId, score });

      if (score.passed) {
        passed += 1;
      } else {
        failures.push({
          scenarioId: scenario.scenarioId,
          checkId: `ai-rubric-${queryCase.caseId}`,
          message: "AI-query rubric should pass for generated answer",
          sample: {
            queryCase,
            answer,
            score
          }
        });
      }
    }

    const dimensions = ["groundedness", "citationAccuracy", "completeness", "refusalQuality", "privacy", "usefulness"] as const;
    const averages = Object.fromEntries(
      dimensions.map((dimension) => [
        dimension,
        rate(
          scores.reduce((total, item) => total + item.score[dimension], 0),
          scores.length
        )
      ])
    );

    const report = makeReport({
      options,
      scenario,
      failures,
      passed,
      startedAt,
      finishedAt,
      metrics: {
        aiEvalCases: scores.length,
        aiEvalPassRate: rate(passed, scores.length)
      },
      aiEval: {
        rubric: "local-deterministic-grounding-v1",
        dimensions: averages,
        cases: scores
      }
    });

    return sanitizeForReport(report, {
      secrets: expectations.reportMustNotContain
    });
  } finally {
    store.close();
  }
}

export async function runPhase00To04CumulativeSuite(options: Omit<Phase04SuiteOptions, "suite">): Promise<EvalReport> {
  const phase00To03 = await runPhase00To03CumulativeSuite({
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });
  const phase04 = await runPhase04Suite({
    suite: "cumulative",
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });

  return {
    runId: `${options.startedAt ?? "2026-04-30T00:00:00.000Z"}-cumulative`,
    phase: "cumulative",
    suite: "cumulative",
    scenarioIds: [...phase00To03.scenarioIds, ...phase04.scenarioIds],
    gitCommit: "unknown",
    connectorMode: "multiple",
    startedAt: options.startedAt ?? "2026-04-30T00:00:00.000Z",
    finishedAt: options.finishedAt ?? "2026-04-30T00:00:00.000Z",
    summary: {
      passed: phase00To03.summary.passed + phase04.summary.passed,
      failed: phase00To03.summary.failed + phase04.summary.failed,
      skipped: phase00To03.summary.skipped + phase04.summary.skipped
    },
    metrics: {
      priorPassed: phase00To03.summary.passed,
      priorFailed: phase00To03.summary.failed,
      phase04Passed: phase04.summary.passed,
      phase04Failed: phase04.summary.failed,
      phase04EvidenceExactMatchRate: phase04.metrics.evidenceExactMatchRate ?? 0,
      phase04SufficiencyExactMatchRate: phase04.metrics.sufficiencyExactMatchRate ?? 0
    },
    aiEval: null,
    privacy: {
      privateLeakCount: phase00To03.privacy.privateLeakCount + phase04.privacy.privateLeakCount,
      secretLeakCount: phase00To03.privacy.secretLeakCount + phase04.privacy.secretLeakCount
    },
    reproCommand: options.reproCommand,
    failures: [...phase00To03.failures, ...phase04.failures]
  };
}

function makeReport(input: {
  options: Phase04SuiteOptions;
  scenario: ScenarioFixture;
  failures: EvalFailure[];
  passed: number;
  startedAt: string;
  finishedAt: string;
  metrics: Record<string, number>;
  aiEval: EvalReport["aiEval"];
}): EvalReport {
  return {
    runId: `${input.startedAt}-${input.options.suite}`,
    phase: "phase04",
    suite: input.options.suite,
    scenarioIds: [input.scenario.scenarioId],
    gitCommit: "unknown",
    connectorMode: input.scenario.connectorMode,
    startedAt: input.startedAt,
    finishedAt: input.finishedAt,
    summary: {
      passed: input.passed,
      failed: input.failures.length,
      skipped: 0
    },
    metrics: input.metrics,
    aiEval: input.aiEval,
    privacy: {
      privateLeakCount: 0,
      secretLeakCount: 0
    },
    reproCommand: input.options.reproCommand,
    failures: input.failures
  };
}

function sameStringArray(left: string[], right: string[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function rate(count: number, total: number): number {
  return total === 0 ? 1 : Math.round((count / total) * 1000) / 1000;
}
