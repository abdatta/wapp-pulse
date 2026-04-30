import { resolve } from "node:path";
import { runPhase00Suite } from "./phase00Suite";
import type { EvalFailure, EvalReport } from "./report";
import { loadScenarioFixture, type ScenarioFixture } from "../fixtures/scenario";
import { ingestScenarioReplay } from "../ingest/ingestReplay";
import { sanitizeForReport } from "../privacy/redaction";
import { LocalMessageStore, type SearchFilters } from "../storage/localStore";

export type Phase01SuiteOptions = {
  suite: "phase01" | "cumulative";
  startedAt?: string;
  finishedAt?: string;
  reproCommand: string;
};

type Phase01StorageExpectations = {
  insertedEventCount: number;
  duplicateEventCount: number;
  rejectedEventCount: number;
  totalMessageCount: number;
  activeVisibleMessageIds: string[];
  deletedMessageIds: string[];
  privateExcludedMessageIds: string[];
  searchIndexedMessageIds: string[];
  editedTextByMessageId: Record<string, string>;
};

type Phase01SearchCase = {
  caseId: string;
  query?: string;
  filters?: Omit<SearchFilters, "query">;
  expectedMessageIds: string[];
};

type Phase01Expectations = ScenarioFixture["expectations"] & {
  storage: Phase01StorageExpectations;
  searchCases: Phase01SearchCase[];
};

const PHASE01_SCENARIO_PATH = resolve(process.cwd(), "fixtures", "phase01", "storage-search.v1.json");

export async function runPhase01Suite(options: Phase01SuiteOptions): Promise<EvalReport> {
  const startedAt = options.startedAt ?? "2026-04-30T00:00:00.000Z";
  const finishedAt = options.finishedAt ?? "2026-04-30T00:00:00.000Z";
  const failures: EvalFailure[] = [];
  let passed = 0;

  const scenario = await loadScenarioFixture(PHASE01_SCENARIO_PATH);
  const expectations = scenario.expectations as Phase01Expectations;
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
      counts.events === expectations.storage.insertedEventCount,
      "stored-event-count",
      "stored event table should contain only unique accepted event ids",
      counts
    );
    check(
      counts.messages === expectations.storage.totalMessageCount,
      "message-count",
      "message projection should contain expected current and deleted messages",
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
      "search index should contain only active non-private text messages"
    );

    for (const messageId of expectations.storage.deletedMessageIds) {
      const message = store.getMessage(messageId);
      check(
        message?.deletedAt !== undefined,
        `deleted-message-${messageId}`,
        "deleted messages should be marked deleted",
        message
      );
    }

    for (const messageId of expectations.storage.privateExcludedMessageIds) {
      const message = store.getMessage(messageId);
      check(
        message?.isPrivateExcluded === true,
        `private-message-${messageId}`,
        "private excluded messages should retain the private flag in storage",
        message
      );
    }

    for (const [messageId, expectedText] of Object.entries(expectations.storage.editedTextByMessageId)) {
      const message = store.getMessage(messageId);
      check(
        message?.text === expectedText,
        `edited-text-${messageId}`,
        "edited messages should update projected text",
        { expected: expectedText, actual: message?.text }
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

      check(ok, `search-${searchCase.caseId}`, "search case should return expected message ids", {
        expected,
        actual,
        searchCase
      });
    }

    const searchPrecision = expectations.searchCases.length === 0 ? 1 : searchCorrect / expectations.searchCases.length;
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
        searchCases: expectations.searchCases.length,
        searchExactMatchRate: searchPrecision
      }
    });

    return sanitizeForReport(report, {
      secrets: expectations.reportMustNotContain
    });
  } finally {
    store.close();
  }
}

export async function runPhase00And01CumulativeSuite(options: Omit<Phase01SuiteOptions, "suite">): Promise<EvalReport> {
  const phase00 = await runPhase00Suite({
    suite: "cumulative",
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });
  const phase01 = await runPhase01Suite({
    suite: "cumulative",
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });

  return {
    runId: `${options.startedAt ?? "2026-04-30T00:00:00.000Z"}-cumulative`,
    phase: "cumulative",
    suite: "cumulative",
    scenarioIds: [...phase00.scenarioIds, ...phase01.scenarioIds],
    gitCommit: "unknown",
    connectorMode: "multiple",
    startedAt: options.startedAt ?? "2026-04-30T00:00:00.000Z",
    finishedAt: options.finishedAt ?? "2026-04-30T00:00:00.000Z",
    summary: {
      passed: phase00.summary.passed + phase01.summary.passed,
      failed: phase00.summary.failed + phase01.summary.failed,
      skipped: phase00.summary.skipped + phase01.summary.skipped
    },
    metrics: {
      phase00Passed: phase00.summary.passed,
      phase00Failed: phase00.summary.failed,
      phase01Passed: phase01.summary.passed,
      phase01Failed: phase01.summary.failed,
      phase01SearchExactMatchRate: phase01.metrics.searchExactMatchRate ?? 0
    },
    aiEval: null,
    privacy: {
      privateLeakCount: phase00.privacy.privateLeakCount + phase01.privacy.privateLeakCount,
      secretLeakCount: phase00.privacy.secretLeakCount + phase01.privacy.secretLeakCount
    },
    reproCommand: options.reproCommand,
    failures: [...phase00.failures, ...phase01.failures]
  };
}

function makeReport(input: {
  options: Phase01SuiteOptions;
  scenario: ScenarioFixture;
  failures: EvalFailure[];
  passed: number;
  startedAt: string;
  finishedAt: string;
  metrics: Record<string, number>;
}): EvalReport {
  return {
    runId: `${input.startedAt}-${input.options.suite}`,
    phase: "phase01",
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

