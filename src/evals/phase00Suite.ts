import { resolve } from "node:path";
import { validateInternalMessageEvent, type InternalMessageEvent } from "../events/schema";
import { loadScenarioFixture, validateScenarioFixture, type ScenarioFixture } from "../fixtures/scenario";
import { countForbiddenLeaks, sanitizeForReport } from "../privacy/redaction";
import { replayScenario, type ReplayResult } from "../replay/replay";
import type { EvalFailure, EvalReport } from "./report";

export type Phase00SuiteOptions = {
  suite: "phase00" | "cumulative";
  startedAt?: string;
  finishedAt?: string;
  reproCommand: string;
};

const PHASE00_SCENARIO_PATH = resolve(
  process.cwd(),
  "fixtures",
  "phase00",
  "whatsapp-adversarial.v1.json"
);

export async function runPhase00Suite(options: Phase00SuiteOptions): Promise<EvalReport> {
  const startedAt = options.startedAt ?? "2026-04-30T00:00:00.000Z";
  const finishedAt = options.finishedAt ?? "2026-04-30T00:00:00.000Z";
  const failures: EvalFailure[] = [];
  let passed = 0;

  const scenario = await loadScenarioFixture(PHASE00_SCENARIO_PATH);
  const replay = await replayScenario(scenario);
  const reconnectReplay = await replayScenario(scenario, {
    includeReconnectReplay: true,
    reconnectReplayCount: 2
  });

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

  check(validateScenarioFixture(scenario).ok, "scenario-envelope-valid", "scenario envelope must be valid");
  check(
    replay.emitted.length === scenario.expectations.emittedEventCount,
    "emitted-count",
    "mock connector emitted an unexpected event count",
    { expected: scenario.expectations.emittedEventCount, actual: replay.emitted.length }
  );
  checkArrayEquals(
    replay.accepted.map((event) => event.eventId),
    scenario.expectations.acceptedEventIds ?? [],
    check,
    "accepted-event-ids",
    "accepted event ids should match fixture expectations"
  );
  checkArrayEquals(
    replay.rejected.map((event) => event.index),
    scenario.expectations.rejectedEventIndexes ?? [],
    check,
    "rejected-event-indexes",
    "rejected event indexes should match fixture expectations"
  );
  checkArrayEquals(
    replay.duplicateEventIds,
    scenario.expectations.duplicateEventIds ?? [],
    check,
    "duplicate-event-ids",
    "duplicate event ids should match fixture expectations"
  );
  check(
    includesRequiredEventTypes(replay.accepted, scenario),
    "required-event-types",
    "accepted events should include all required event types"
  );
  check(
    privateExcludedChatsAreLabeled(replay.accepted, scenario),
    "private-excluded-labels",
    "private excluded chats must be labeled consistently"
  );
  check(
    reconnectReplay.duplicateEventIds.includes("evt-direct-001") &&
      reconnectReplay.duplicateEventIds.includes("evt-group-001"),
    "reconnection-replay-duplicates",
    "reconnection replay should repeat the first connector events deterministically",
    reconnectReplay.duplicateEventIds
  );
  check(
    await deterministicReplayMatches(scenario),
    "deterministic-replay",
    "mock connector replay should be stable for the same fixture and seed"
  );
  check(
    replay.rejected.every((event) => event.issues.length > 0),
    "malformed-events-have-issues",
    "malformed events should produce validation issues instead of crashing"
  );

  const reportWithoutPrivacyCounts = makeReport({
    options,
    scenario,
    replay,
    failures,
    passed,
    startedAt,
    finishedAt,
    privateLeakCount: 0,
    secretLeakCount: 0
  });
  const sanitizedReport = sanitizeForReport(reportWithoutPrivacyCounts, {
    secrets: scenario.expectations.reportMustNotContain
  });
  const leakCount = countForbiddenLeaks(sanitizedReport, scenario.expectations.reportMustNotContain ?? []);

  check(leakCount === 0, "redacted-report", "eval report must not leak configured secrets or private text", {
    leakCount
  });

  const finalReport = makeReport({
    options,
    scenario,
    replay,
    failures,
    passed,
    startedAt,
    finishedAt,
    privateLeakCount: 0,
    secretLeakCount: leakCount
  });

  return sanitizeForReport(finalReport, {
    secrets: scenario.expectations.reportMustNotContain
  });
}

function makeReport(input: {
  options: Phase00SuiteOptions;
  scenario: ScenarioFixture;
  replay: ReplayResult;
  failures: EvalFailure[];
  passed: number;
  startedAt: string;
  finishedAt: string;
  privateLeakCount: number;
  secretLeakCount: number;
}): EvalReport {
  return {
    runId: `${input.startedAt}-${input.options.suite}`,
    phase: "phase00",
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
    metrics: {
      emittedEvents: input.replay.emitted.length,
      acceptedEvents: input.replay.accepted.length,
      rejectedEvents: input.replay.rejected.length,
      duplicateEventIds: input.replay.duplicateEventIds.length
    },
    aiEval: null,
    privacy: {
      privateLeakCount: input.privateLeakCount,
      secretLeakCount: input.secretLeakCount
    },
    reproCommand: input.options.reproCommand,
    failures: input.failures,
    samples: {
      acceptedEvents: input.replay.accepted,
      rejectedEvents: input.replay.rejected
    }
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

function includesRequiredEventTypes(events: InternalMessageEvent[], scenario: ScenarioFixture): boolean {
  const actual = new Set(events.map((event) => event.eventType));
  return (scenario.expectations.requiredEventTypes ?? []).every((eventType) => actual.has(eventType));
}

function privateExcludedChatsAreLabeled(events: InternalMessageEvent[], scenario: ScenarioFixture): boolean {
  const privateChatIds = new Set(scenario.expectations.privateExcludedChatIds ?? []);

  for (const event of events) {
    if (privateChatIds.has(event.chat.chatId) && event.chat.isPrivateExcluded !== true) {
      return false;
    }
  }

  return true;
}

async function deterministicReplayMatches(scenario: ScenarioFixture): Promise<boolean> {
  const first = await replayScenario(scenario, { shuffle: true, seed: scenario.seed });
  const second = await replayScenario(scenario, { shuffle: true, seed: scenario.seed });

  return JSON.stringify(first.emitted) === JSON.stringify(second.emitted);
}

export function eventIsValidForPhase00(event: unknown): boolean {
  return validateInternalMessageEvent(event).ok;
}
