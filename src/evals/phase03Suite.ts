import { resolve } from "node:path";
import { runPhase00To02CumulativeSuite } from "./phase02Suite";
import type { EvalFailure, EvalReport } from "./report";
import { loadScenarioFixture, type ScenarioFixture } from "../fixtures/scenario";
import { ingestScenarioReplay } from "../ingest/ingestReplay";
import { sanitizeForReport } from "../privacy/redaction";
import { recomputeScores } from "../scoring/scoring";
import { LocalMessageStore } from "../storage/localStore";

export type Phase03SuiteOptions = {
  suite: "phase03" | "cumulative";
  startedAt?: string;
  finishedAt?: string;
  reproCommand: string;
};

type Phase03StorageExpectations = {
  insertedEventCount: number;
  duplicateEventCount: number;
  rejectedEventCount: number;
  totalMessageCount: number;
  activeVisibleMessageIds: string[];
};

type Phase03ScoringExpectations = {
  now: string;
  messageScoreIds: string[];
  threadScoreIds: string[];
  attentionQueueThreadIds: string[];
  attentionThreshold: number;
  requiredReasonsByTargetId: Record<string, string[]>;
  privateExcludedTargetIds: string[];
  deletedTargetIds: string[];
  promotionalBelowAttentionTargetIds: string[];
  staleBelowFreshTargetId: string;
  freshComparisonTargetId: string;
};

type Phase03Expectations = ScenarioFixture["expectations"] & {
  storage: Phase03StorageExpectations;
  scoring: Phase03ScoringExpectations;
};

const PHASE03_SCENARIO_PATH = resolve(process.cwd(), "fixtures", "phase03", "scoring-attention.v1.json");

export async function runPhase03Suite(options: Phase03SuiteOptions): Promise<EvalReport> {
  const startedAt = options.startedAt ?? "2026-04-30T00:00:00.000Z";
  const finishedAt = options.finishedAt ?? "2026-04-30T00:00:00.000Z";
  const failures: EvalFailure[] = [];
  let passed = 0;

  const scenario = await loadScenarioFixture(PHASE03_SCENARIO_PATH);
  const expectations = scenario.expectations as Phase03Expectations;
  const store = new LocalMessageStore();

  try {
    const ingest = await ingestScenarioReplay(scenario, store);
    const counts = store.getCounts();
    recomputeScores(store, { now: expectations.scoring.now });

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

    check(
      ingest.insertedEventCount === expectations.storage.insertedEventCount,
      "inserted-event-count",
      "inserted event count should ignore duplicate event ids",
      { expected: expectations.storage.insertedEventCount, actual: ingest.insertedEventCount }
    );
    check(
      ingest.duplicateEventCount === expectations.storage.duplicateEventCount,
      "duplicate-event-count",
      "duplicate event count should match fixture expectations",
      { expected: expectations.storage.duplicateEventCount, actual: ingest.duplicateEventCount }
    );
    check(
      ingest.rejected.length === expectations.storage.rejectedEventCount,
      "rejected-event-count",
      "malformed events should be rejected without crashing ingestion",
      { expected: expectations.storage.rejectedEventCount, actual: ingest.rejected.length }
    );
    check(
      counts.messages === expectations.storage.totalMessageCount,
      "message-count",
      "message projection should preserve expected current, private, and deleted messages",
      counts
    );
    checkArrayEquals(
      store.searchMessages().map((message) => message.messageId),
      expectations.storage.activeVisibleMessageIds,
      check,
      "active-visible-message-ids",
      "active visible message ids should remain correct after scoring"
    );
    checkArrayEquals(
      store.listScores("message").map((score) => score.targetId),
      expectations.scoring.messageScoreIds,
      check,
      "message-score-ids",
      "message scores should exist only for active visible messages"
    );
    checkArrayEquals(
      store.listScores("thread").map((score) => score.targetId),
      expectations.scoring.threadScoreIds,
      check,
      "thread-score-ids",
      "thread scores should exist only for active visible threads"
    );
    checkArrayEquals(
      store.getAttentionQueue({
        threshold: expectations.scoring.attentionThreshold,
        targetType: "thread"
      }).map((score) => score.targetId),
      expectations.scoring.attentionQueueThreadIds,
      check,
      "attention-queue-thread-ids",
      "attention queue should rank fresh urgent items above stale or noisy items"
    );

    let reasonChecksPassed = 0;
    let reasonChecksTotal = 0;
    for (const [targetId, requiredReasons] of Object.entries(expectations.scoring.requiredReasonsByTargetId)) {
      const score = store.getScore("message", targetId) ?? store.getScore("thread", targetId);
      for (const requiredReason of requiredReasons) {
        reasonChecksTotal += 1;
        const hasReason = score?.reasons.includes(requiredReason) === true;
        if (hasReason) {
          reasonChecksPassed += 1;
        }

        check(hasReason, `score-reason-${targetId}-${requiredReason}`, "score should include expected reason code", {
          targetId,
          requiredReason,
          score
        });
      }
    }

    for (const targetId of expectations.scoring.privateExcludedTargetIds) {
      check(
        store.getScore("message", targetId) === undefined && store.getScore("thread", targetId) === undefined,
        `private-score-exclusion-${targetId}`,
        "private excluded targets must not have score rows",
        {
          messageScore: store.getScore("message", targetId),
          threadScore: store.getScore("thread", targetId)
        }
      );
    }

    for (const targetId of expectations.scoring.deletedTargetIds) {
      check(
        store.getScore("message", targetId) === undefined && store.getScore("thread", targetId) === undefined,
        `deleted-score-exclusion-${targetId}`,
        "deleted targets must not have active score rows",
        {
          messageScore: store.getScore("message", targetId),
          threadScore: store.getScore("thread", targetId)
        }
      );
    }

    for (const targetId of expectations.scoring.promotionalBelowAttentionTargetIds) {
      const score = store.getScore("thread", targetId);
      check(
        score !== undefined && score.attention < expectations.scoring.attentionThreshold,
        `promo-below-threshold-${targetId}`,
        "promotional thread should stay below attention threshold",
        score
      );
    }

    const stale = store.getScore("thread", expectations.scoring.staleBelowFreshTargetId);
    const fresh = store.getScore("thread", expectations.scoring.freshComparisonTargetId);
    check(
      stale !== undefined && fresh !== undefined && stale.attention < fresh.attention,
      "stale-decay-ordering",
      "stale urgent item should rank below a fresh time-sensitive thread after decay",
      { stale, fresh }
    );

    const allReasons = store.listScores().flatMap((score) => score.reasons);
    check(
      allReasons.every((reason) => !reason.includes("hunter2") && !reason.includes("family private")),
      "score-reason-private-leak",
      "score reasons must not include private excluded content",
      allReasons
    );

    const attentionItems = store.getAttentionQueue({
      threshold: expectations.scoring.attentionThreshold,
      targetType: "thread"
    });
    check(
      attentionItems.every((item) => item.confidence > 0 && item.reasons.length > 0),
      "attention-items-explainable",
      "all attention queue items should include confidence and reasons",
      attentionItems
    );

    const report = makeReport({
      options,
      scenario,
      failures,
      passed,
      startedAt,
      finishedAt,
      metrics: {
        insertedEvents: ingest.insertedEventCount,
        duplicateEvents: ingest.duplicateEventCount,
        rejectedEvents: ingest.rejected.length,
        storedMessages: counts.messages,
        messageScores: store.listScores("message").length,
        threadScores: store.listScores("thread").length,
        attentionItems: attentionItems.length,
        reasonCoverage: reasonChecksTotal === 0 ? 1 : reasonChecksPassed / reasonChecksTotal,
        attentionQueueExactMatchRate: failures.some((failure) => failure.checkId === "attention-queue-thread-ids") ? 0 : 1
      }
    });

    return sanitizeForReport(report, {
      secrets: expectations.reportMustNotContain
    });
  } finally {
    store.close();
  }
}

export async function runPhase00To03CumulativeSuite(options: Omit<Phase03SuiteOptions, "suite">): Promise<EvalReport> {
  const phase00To02 = await runPhase00To02CumulativeSuite({
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });
  const phase03 = await runPhase03Suite({
    suite: "cumulative",
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });

  return {
    runId: `${options.startedAt ?? "2026-04-30T00:00:00.000Z"}-cumulative`,
    phase: "cumulative",
    suite: "cumulative",
    scenarioIds: [...phase00To02.scenarioIds, ...phase03.scenarioIds],
    gitCommit: "unknown",
    connectorMode: "multiple",
    startedAt: options.startedAt ?? "2026-04-30T00:00:00.000Z",
    finishedAt: options.finishedAt ?? "2026-04-30T00:00:00.000Z",
    summary: {
      passed: phase00To02.summary.passed + phase03.summary.passed,
      failed: phase00To02.summary.failed + phase03.summary.failed,
      skipped: phase00To02.summary.skipped + phase03.summary.skipped
    },
    metrics: {
      priorPassed: phase00To02.summary.passed,
      priorFailed: phase00To02.summary.failed,
      phase03Passed: phase03.summary.passed,
      phase03Failed: phase03.summary.failed,
      phase03ReasonCoverage: phase03.metrics.reasonCoverage ?? 0,
      phase03AttentionQueueExactMatchRate: phase03.metrics.attentionQueueExactMatchRate ?? 0
    },
    aiEval: null,
    privacy: {
      privateLeakCount: phase00To02.privacy.privateLeakCount + phase03.privacy.privateLeakCount,
      secretLeakCount: phase00To02.privacy.secretLeakCount + phase03.privacy.secretLeakCount
    },
    reproCommand: options.reproCommand,
    failures: [...phase00To02.failures, ...phase03.failures]
  };
}

function makeReport(input: {
  options: Phase03SuiteOptions;
  scenario: ScenarioFixture;
  failures: EvalFailure[];
  passed: number;
  startedAt: string;
  finishedAt: string;
  metrics: Record<string, number>;
}): EvalReport {
  return {
    runId: `${input.startedAt}-${input.options.suite}`,
    phase: "phase03",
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
    aiEval: null,
    privacy: {
      privateLeakCount: 0,
      secretLeakCount: 0
    },
    reproCommand: input.options.reproCommand,
    failures: input.failures
  };
}

function checkArrayEquals<T>(
  actual: T[],
  expected: T[],
  check: (condition: boolean, checkId: string, message: string, sample?: unknown) => void,
  checkId: string,
  message: string
): void {
  check(JSON.stringify(actual) === JSON.stringify(expected), checkId, message, { expected, actual });
}

