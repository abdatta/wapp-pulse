import { resolve } from "node:path";
import { runPhase00And01CumulativeSuite } from "./phase01Suite";
import type { EvalFailure, EvalReport } from "./report";
import { loadScenarioFixture, type ScenarioFixture } from "../fixtures/scenario";
import { ingestScenarioReplay } from "../ingest/ingestReplay";
import { sanitizeForReport } from "../privacy/redaction";
import { LocalMessageStore, type SearchFilters } from "../storage/localStore";

export type Phase02SuiteOptions = {
  suite: "phase02" | "cumulative";
  startedAt?: string;
  finishedAt?: string;
  reproCommand: string;
};

type Phase02StorageExpectations = {
  insertedEventCount: number;
  duplicateEventCount: number;
  rejectedEventCount: number;
  totalMessageCount: number;
  activeVisibleMessageIds: string[];
  searchIndexedMessageIds: string[];
};

type Phase02ThreadExpectations = {
  totalThreadCount: number;
  activeThreadIds: string[];
  resolvedThreadIds: string[];
  assignments: Record<string, string>;
  threadMessages: Record<string, string[]>;
  requiredReasonByMessageId: Record<string, string>;
  titleContains: Record<string, string>;
  privateExcludedMessageIds: string[];
};

type Phase02SearchCase = {
  caseId: string;
  query?: string;
  filters?: Omit<SearchFilters, "query">;
  expectedMessageIds: string[];
};

type Phase02Expectations = ScenarioFixture["expectations"] & {
  storage: Phase02StorageExpectations;
  threads: Phase02ThreadExpectations;
  searchCases: Phase02SearchCase[];
};

const PHASE02_SCENARIO_PATH = resolve(process.cwd(), "fixtures", "phase02", "threading.v1.json");

export async function runPhase02Suite(options: Phase02SuiteOptions): Promise<EvalReport> {
  const startedAt = options.startedAt ?? "2026-04-30T00:00:00.000Z";
  const finishedAt = options.finishedAt ?? "2026-04-30T00:00:00.000Z";
  const failures: EvalFailure[] = [];
  let passed = 0;

  const scenario = await loadScenarioFixture(PHASE02_SCENARIO_PATH);
  const expectations = scenario.expectations as Phase02Expectations;
  const store = new LocalMessageStore();

  try {
    const ingest = await ingestScenarioReplay(scenario, store);
    const counts = store.getCounts();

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
      "active visible message ids should exclude private and deleted messages"
    );
    checkArrayEquals(
      store.getSearchIndexedMessageIds(),
      expectations.storage.searchIndexedMessageIds,
      check,
      "search-indexed-message-ids",
      "search index should stay correct after thread updates"
    );
    check(
      counts.threads === expectations.threads.totalThreadCount,
      "thread-count",
      "thread count should match expected deterministic grouping",
      { expected: expectations.threads.totalThreadCount, actual: counts.threads }
    );
    checkArrayEquals(
      store.listThreads(true).map((thread) => thread.threadId),
      expectations.threads.activeThreadIds,
      check,
      "active-thread-ids",
      "active thread ids should match expected groups"
    );

    for (const threadId of expectations.threads.resolvedThreadIds) {
      check(
        store.getThread(threadId)?.status === "resolved",
        `resolved-thread-${threadId}`,
        "threads with only deleted messages should become resolved",
        store.getThread(threadId)
      );
    }

    const activeAssignments = Object.fromEntries(
      store.listThreadAssignments(true).map((assignment) => [assignment.messageId, assignment.threadId])
    );
    checkObjectEquals(
      activeAssignments,
      expectations.threads.assignments,
      check,
      "thread-assignments",
      "active message-to-thread assignments should match expectations"
    );

    for (const [threadId, expectedMessageIds] of Object.entries(expectations.threads.threadMessages)) {
      checkArrayEquals(
        store.getThreadMessageIds(threadId),
        expectedMessageIds,
        check,
        `thread-messages-${threadId}`,
        "thread message ordering should be stable and occurrence-time based"
      );
    }

    let reasonCoverage = 0;
    for (const [messageId, requiredReason] of Object.entries(expectations.threads.requiredReasonByMessageId)) {
      const assignment = store.getThreadAssignment(messageId);
      const hasReason = assignment?.assignmentReasons.includes(requiredReason) === true;
      if (hasReason) {
        reasonCoverage += 1;
      }

      check(hasReason, `thread-reason-${messageId}`, "thread assignment should include expected rationale", {
        requiredReason,
        assignment
      });
    }

    for (const [threadId, expectedText] of Object.entries(expectations.threads.titleContains)) {
      const thread = store.getThread(threadId);
      check(
        thread?.title.includes(expectedText) === true,
        `thread-title-${threadId}`,
        "thread title should reflect edited message state when the source message changes",
        thread
      );
    }

    for (const messageId of expectations.threads.privateExcludedMessageIds) {
      check(
        store.getThreadAssignment(messageId) === undefined,
        `private-thread-exclusion-${messageId}`,
        "private excluded messages must not receive thread assignments",
        store.getThreadAssignment(messageId)
      );
    }

    let searchCorrect = 0;
    for (const searchCase of expectations.searchCases) {
      const actual = store
        .searchMessages({
          query: searchCase.query,
          ...(searchCase.filters ?? {})
        })
        .map((message) => message.messageId);
      const expected = searchCase.expectedMessageIds;
      const ok = JSON.stringify(actual) === JSON.stringify(expected);
      if (ok) {
        searchCorrect += 1;
      }

      check(ok, `search-${searchCase.caseId}`, "thread-aware search should return expected message ids", {
        expected,
        actual,
        searchCase
      });
    }

    const assignmentTotal = Object.keys(expectations.threads.requiredReasonByMessageId).length;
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
        threads: counts.threads,
        activeThreads: counts.activeThreads,
        assignmentExactMatchRate: failures.some((failure) => failure.checkId === "thread-assignments") ? 0 : 1,
        rationaleCoverage: assignmentTotal === 0 ? 1 : reasonCoverage / assignmentTotal,
        searchExactMatchRate: expectations.searchCases.length === 0 ? 1 : searchCorrect / expectations.searchCases.length
      }
    });

    return sanitizeForReport(report, {
      secrets: expectations.reportMustNotContain
    });
  } finally {
    store.close();
  }
}

export async function runPhase00To02CumulativeSuite(options: Omit<Phase02SuiteOptions, "suite">): Promise<EvalReport> {
  const phase00And01 = await runPhase00And01CumulativeSuite({
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });
  const phase02 = await runPhase02Suite({
    suite: "cumulative",
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });

  return {
    runId: `${options.startedAt ?? "2026-04-30T00:00:00.000Z"}-cumulative`,
    phase: "cumulative",
    suite: "cumulative",
    scenarioIds: [...phase00And01.scenarioIds, ...phase02.scenarioIds],
    gitCommit: "unknown",
    connectorMode: "multiple",
    startedAt: options.startedAt ?? "2026-04-30T00:00:00.000Z",
    finishedAt: options.finishedAt ?? "2026-04-30T00:00:00.000Z",
    summary: {
      passed: phase00And01.summary.passed + phase02.summary.passed,
      failed: phase00And01.summary.failed + phase02.summary.failed,
      skipped: phase00And01.summary.skipped + phase02.summary.skipped
    },
    metrics: {
      priorPassed: phase00And01.summary.passed,
      priorFailed: phase00And01.summary.failed,
      phase02Passed: phase02.summary.passed,
      phase02Failed: phase02.summary.failed,
      phase02AssignmentExactMatchRate: phase02.metrics.assignmentExactMatchRate ?? 0,
      phase02RationaleCoverage: phase02.metrics.rationaleCoverage ?? 0
    },
    aiEval: null,
    privacy: {
      privateLeakCount: phase00And01.privacy.privateLeakCount + phase02.privacy.privateLeakCount,
      secretLeakCount: phase00And01.privacy.secretLeakCount + phase02.privacy.secretLeakCount
    },
    reproCommand: options.reproCommand,
    failures: [...phase00And01.failures, ...phase02.failures]
  };
}

function makeReport(input: {
  options: Phase02SuiteOptions;
  scenario: ScenarioFixture;
  failures: EvalFailure[];
  passed: number;
  startedAt: string;
  finishedAt: string;
  metrics: Record<string, number>;
}): EvalReport {
  return {
    runId: `${input.startedAt}-${input.options.suite}`,
    phase: "phase02",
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

function checkObjectEquals(
  actual: Record<string, string>,
  expected: Record<string, string>,
  check: (condition: boolean, checkId: string, message: string, sample?: unknown) => void,
  checkId: string,
  message: string
): void {
  check(JSON.stringify(actual) === JSON.stringify(expected), checkId, message, { expected, actual });
}

