import { resolve } from "node:path";
import type { EvalFailure, EvalReport } from "./report";
import { runPhase00To06CumulativeSuite } from "./phase06Suite";
import { loadScenarioFixture, type ScenarioFixture } from "../fixtures/scenario";
import { ingestScenarioReplay } from "../ingest/ingestReplay";
import { countForbiddenLeaks, sanitizeForReport } from "../privacy/redaction";
import { answerQuestion } from "../query/aiQuery";
import { recomputeScores } from "../scoring/scoring";
import { createDashboardServer } from "../server/dashboardServer";
import { LocalMessageStore } from "../storage/localStore";

export type Phase07SuiteOptions = {
  suite: "phase07" | "cumulative";
  startedAt?: string;
  finishedAt?: string;
  reproCommand: string;
};

type Phase07Expectations = ScenarioFixture["expectations"] & {
  identity: {
    aliasContactId: string;
    alias: string;
    directThreadId: string;
    groupThreadId: string;
    expectedGroupName: string;
    expectedDirectStakeholders: string[];
    expectedGroupStakeholders: string[];
    expectedSearchByNameMessageIds: string[];
    manualPendingChatId: string;
    manualPendingMessageId: string;
  };
};

const PHASE07_SCENARIO_PATH = resolve(
  process.cwd(),
  "fixtures",
  "phase07",
  "privacy-identity-stakeholders.v1.json"
);

export async function runPhase07Suite(options: Phase07SuiteOptions): Promise<EvalReport> {
  const startedAt = options.startedAt ?? "2026-04-30T00:00:00.000Z";
  const finishedAt = options.finishedAt ?? "2026-04-30T00:00:00.000Z";
  const failures: EvalFailure[] = [];
  let passed = 0;

  const scenario = await loadScenarioFixture(PHASE07_SCENARIO_PATH);
  const expectations = scenario.expectations as Phase07Expectations;
  const store = new LocalMessageStore();

  try {
    const ingest = await ingestScenarioReplay(scenario, store);
    store.setIdentityAlias("contact", expectations.identity.aliasContactId, expectations.identity.alias);
    recomputeScores(store, { now: scenario.now });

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

    const directStakeholders = store.getThreadStakeholders(expectations.identity.directThreadId);
    const groupStakeholders = store.getThreadStakeholders(expectations.identity.groupThreadId);
    const group = store.getGroup("chat-phase07-family");
    const contact = store.getContact(expectations.identity.aliasContactId);
    const searchByName = store.searchMessages({ query: "Priya", limit: 10 });
    const searchByPhone = store.searchMessages({ query: "+15550101010", limit: 10 });
    const pendingSearchBeforeInclude = store.searchMessages({ query: "Live connector pending", limit: 10 });
    const auditBeforeInclude = store.getPrivacyAudit();
    const actionAnswer = answerQuestion(store, "What do I need to do today?");

    check(ingest.insertedEventCount === 6, "ingest-count", "Phase 07 fixture should ingest all valid events", ingest);
    check(contact?.displayName === "Priya S.", "contact-alias", "contact alias should be preferred for display", contact);
    check(group?.displayName === expectations.identity.expectedGroupName, "group-display-name", "group display name should be stored", group);
    check(
      sameArray(
        directStakeholders.map((stakeholder) => stakeholder.displayName),
        expectations.identity.expectedDirectStakeholders
      ),
      "direct-thread-stakeholders",
      "direct thread should expose aliased human stakeholder name",
      directStakeholders
    );
    check(
      sameArray(
        groupStakeholders.map((stakeholder) => stakeholder.displayName).sort(),
        [...expectations.identity.expectedGroupStakeholders].sort()
      ),
      "group-thread-stakeholders",
      "group thread should expose all visible human stakeholders",
      groupStakeholders
    );
    check(
      groupStakeholders.every((stakeholder) => stakeholder.groupDisplayName === expectations.identity.expectedGroupName),
      "group-name-on-stakeholders",
      "group stakeholders should include the group display name",
      groupStakeholders
    );
    check(
      sameArray(
        searchByName.map((message) => message.messageId),
        expectations.identity.expectedSearchByNameMessageIds
      ),
      "search-by-contact-name",
      "search should rank visible messages by contact display name",
      searchByName
    );
    check(searchByPhone.length === 0, "phone-id-not-searchable", "phone-like ids should not be searchable display terms", searchByPhone);
    check(
      pendingSearchBeforeInclude.length === 0,
      "manual-pending-default",
      "future real adapter chats should default to manual pending and stay out of search",
      pendingSearchBeforeInclude
    );
    check(
      auditBeforeInclude.chats.some(
        (chat) => chat.chatId === expectations.identity.manualPendingChatId && chat.privacyPolicy === "manual_pending"
      ),
      "privacy-audit-manual-pending",
      "privacy audit should expose manual pending state for future real adapter chats",
      auditBeforeInclude
    );

    store.setChatPrivacy(expectations.identity.manualPendingChatId, "included");
    const pendingSearchAfterInclude = store.searchMessages({ query: "Live connector pending", limit: 10 });
    check(
      pendingSearchAfterInclude.map((message) => message.messageId).includes(expectations.identity.manualPendingMessageId),
      "manual-include-enables-derived-surfaces",
      "manual include should make a pending chat searchable",
      pendingSearchAfterInclude
    );

    store.setChatPrivacy("chat-phase07-priya", "excluded");
    const excludedSearch = store.searchMessages({ query: "passport", limit: 10 });
    check(excludedSearch.length === 0, "manual-exclude-removes-derived-surfaces", "manual exclude should remove derived search results", excludedSearch);

    const apiChecks = await runApiChecks(store, expectations);
    check(apiChecks.ok, "api-identity-stakeholders", "dashboard API should expose privacy audit and thread stakeholders", apiChecks);
    check(
      actionAnswer.status === "answered" && JSON.stringify(actionAnswer).includes("Priya S."),
      "ai-query-display-name",
      "AI-query evidence should use allowed display names",
      actionAnswer
    );

    const serialized = JSON.stringify({
      directStakeholders,
      groupStakeholders,
      group,
      contact,
      searchByNameIds: searchByName.map((message) => message.messageId),
      searchByPhoneIds: searchByPhone.map((message) => message.messageId),
      auditBeforeInclude,
      actionAnswer,
      apiChecks
    });
    const leakCount = countForbiddenLeaks(serialized, expectations.reportMustNotContain ?? []);
    check(leakCount === 0, "phase07-privacy-leaks", "Phase 07 outputs must not leak private names, secrets, or phone-like ids", {
      leakCount
    });

    const report = makeReport({
      options,
      scenario,
      failures,
      passed,
      startedAt,
      finishedAt,
      metrics: {
        insertedEvents: ingest.insertedEventCount,
        visibleContacts: store.listContacts().length,
        visibleGroups: store.listGroups().length,
        groupStakeholders: groupStakeholders.length,
        privacyAuditChats: auditBeforeInclude.chats.length
      }
    });

    return sanitizeForReport(report, {
      secrets: expectations.reportMustNotContain
    });
  } finally {
    store.close();
  }
}

export async function runPhase00To07CumulativeSuite(options: Omit<Phase07SuiteOptions, "suite">): Promise<EvalReport> {
  const phase00To06 = await runPhase00To06CumulativeSuite({
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });
  const phase07 = await runPhase07Suite({
    suite: "cumulative",
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });

  return {
    runId: `${options.startedAt ?? "2026-04-30T00:00:00.000Z"}-cumulative`,
    phase: "cumulative",
    suite: "cumulative",
    scenarioIds: [...phase00To06.scenarioIds, ...phase07.scenarioIds],
    gitCommit: "unknown",
    connectorMode: "multiple",
    startedAt: options.startedAt ?? "2026-04-30T00:00:00.000Z",
    finishedAt: options.finishedAt ?? "2026-04-30T00:00:00.000Z",
    summary: {
      passed: phase00To06.summary.passed + phase07.summary.passed,
      failed: phase00To06.summary.failed + phase07.summary.failed,
      skipped: phase00To06.summary.skipped + phase07.summary.skipped
    },
    metrics: {
      priorPassed: phase00To06.summary.passed,
      priorFailed: phase00To06.summary.failed,
      phase07Passed: phase07.summary.passed,
      phase07Failed: phase07.summary.failed
    },
    aiEval: null,
    privacy: {
      privateLeakCount: phase00To06.privacy.privateLeakCount + phase07.privacy.privateLeakCount,
      secretLeakCount: phase00To06.privacy.secretLeakCount + phase07.privacy.secretLeakCount
    },
    reproCommand: options.reproCommand,
    failures: [...phase00To06.failures, ...phase07.failures]
  };
}

async function runApiChecks(store: LocalMessageStore, expectations: Phase07Expectations): Promise<{
  ok: boolean;
  threadStakeholders?: string[];
  auditPolicies?: string[];
}> {
  const app = await createDashboardServer(store);
  const port = await app.listen(0);
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const thread = await getJson(`${baseUrl}/api/threads/${expectations.identity.groupThreadId}`);
    const audit = await getJson(`${baseUrl}/api/privacy/audit`);
    const threadStakeholders = thread.thread.stakeholders.map((stakeholder: { displayName: string }) => stakeholder.displayName);
    const auditPolicies = audit.chats.map((chat: { privacyPolicy: string }) => chat.privacyPolicy);

    return {
      ok:
        threadStakeholders.includes("Asha Rao") &&
        threadStakeholders.includes("Ravi Rao") &&
        auditPolicies.includes("manual_pending") === false,
      threadStakeholders,
      auditPolicies
    };
  } finally {
    await app.closeWithoutStore();
  }
}

function makeReport(input: {
  options: Phase07SuiteOptions;
  scenario: ScenarioFixture;
  failures: EvalFailure[];
  passed: number;
  startedAt: string;
  finishedAt: string;
  metrics: Record<string, number>;
}): EvalReport {
  return {
    runId: `${input.startedAt}-${input.options.suite}`,
    phase: "phase07",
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

async function getJson(url: string): Promise<any> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} failed: ${response.status}`);
  }
  return response.json();
}

function sameArray(left: string[], right: string[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
