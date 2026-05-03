import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import type { InternalMessageEvent } from "../events/schema";
import type { ScenarioFixture } from "../fixtures/scenario";
import { ingestScenarioReplay } from "../ingest/ingestReplay";
import { countForbiddenLeaks, sanitizeForReport } from "../privacy/redaction";
import { answerQuestion } from "../query/aiQuery";
import { recomputeScores } from "../scoring/scoring";
import { createDashboardServer } from "../server/dashboardServer";
import { LocalMessageStore } from "../storage/localStore";
import { runPhase00To05CumulativeSuite } from "./phase05Suite";
import type { EvalFailure, EvalReport } from "./report";

export type Phase06SuiteOptions = {
  suite: "phase06" | "final" | "cumulative";
  startedAt?: string;
  finishedAt?: string;
  reproCommand: string;
};

const STARTED_AT = "2026-04-30T00:00:00.000Z";
const PHASE06_NOW = "2026-04-30T18:00:00.000Z";
const LARGE_CORPUS_EVENT_COUNT = 260;
const PERFORMANCE_BUDGET_MS = 8_000;
const API_MAX_LIMIT = 200;
const FORBIDDEN = [
  "phase06 private password",
  "phase06-hunter2",
  "sk-phase06-private-secret-123",
  "sk-phase06-visible-secret-123"
];

type Check = (condition: boolean, checkId: string, message: string, sample?: unknown) => void;

export async function runPhase06Suite(options: Phase06SuiteOptions): Promise<EvalReport> {
  const startedAt = options.startedAt ?? STARTED_AT;
  const finishedAt = options.finishedAt ?? STARTED_AT;
  const failures: EvalFailure[] = [];
  let passed = 0;

  const check: Check = (condition, checkId, message, sample) => {
    if (condition) {
      passed += 1;
      return;
    }

    failures.push({
      scenarioId: "phase06-final-hardening",
      checkId,
      message,
      sample
    });
  };

  const scenario = buildLargeCorpusScenario();
  const store = new LocalMessageStore();

  try {
    const start = performance.now();
    const ingest = await ingestScenarioReplay(scenario, store);
    recomputeScores(store, { now: PHASE06_NOW });
    const actionAnswer = answerQuestion(store, "What do I need to do today?");
    const elapsedMs = performance.now() - start;

    check(
      elapsedMs <= PERFORMANCE_BUDGET_MS,
      "large-corpus-performance-budget",
      "large synthetic replay, scoring, and query should stay within the MVP smoke budget",
      { budgetMs: PERFORMANCE_BUDGET_MS, eventCount: scenario.events.length }
    );
    check(
      ingest.insertedEventCount === LARGE_CORPUS_EVENT_COUNT,
      "large-corpus-insert-count",
      "large synthetic replay should ingest the expected number of unique valid events",
      { expected: LARGE_CORPUS_EVENT_COUNT, actual: ingest.insertedEventCount }
    );
    check(
      ingest.duplicateEventCount === 1 && ingest.rejected.length === 1,
      "large-corpus-recovery",
      "large synthetic replay should recover from duplicates and malformed events",
      { duplicateEventCount: ingest.duplicateEventCount, rejectedCount: ingest.rejected.length }
    );
    check(
      store.getCounts().activeVisibleMessages > 200 && store.getCounts().searchIndexedMessages > 200,
      "large-corpus-derived-state",
      "large synthetic replay should preserve storage projection and search indexing at scale",
      store.getCounts()
    );
    check(
      store.searchMessages({ query: "clinic", limit: 500 }).length >= 20,
      "large-corpus-search",
      "large synthetic replay should remain searchable after indexing",
      store.searchMessages({ query: "clinic", limit: 5 })
    );
    check(
      store.getAttentionQueue({ threshold: 0.55, targetType: "thread", limit: 10 }).length > 0,
      "large-corpus-attention",
      "large synthetic replay should produce an attention queue",
      store.getAttentionQueue({ threshold: 0.55, targetType: "thread", limit: 3 })
    );
    check(
      actionAnswer.status === "answered" && actionAnswer.citations.length > 0,
      "large-corpus-ai-query",
      "large synthetic replay should support evidence-backed AI-query over visible data",
      actionAnswer
    );
    check(
      countForbiddenLeaks(
        {
          counts: store.getCounts(),
          actionAnswer,
          privateSearch: store.searchMessages({ query: "phase06-hunter2", limit: 20 })
        },
        FORBIDDEN
      ) === 0,
      "large-corpus-privacy",
      "large synthetic replay, scoring, and AI-query outputs must not leak private or secret strings",
      actionAnswer
    );

    await checkDashboardHardening(store, check);
    await checkDocumentationAndRuntime(check);
    await checkReadOnlySourceAudit(check);

    const report = makeReport({
      options,
      failures,
      passed,
      startedAt,
      finishedAt,
      metrics: {
        largeCorpusEvents: scenario.events.length,
        insertedEvents: ingest.insertedEventCount,
        duplicateEvents: ingest.duplicateEventCount,
        rejectedEvents: ingest.rejected.length,
        activeVisibleMessages: store.getCounts().activeVisibleMessages,
        performanceBudgetMs: PERFORMANCE_BUDGET_MS,
        apiMaxLimit: API_MAX_LIMIT
      }
    });

    return sanitizeForReport(report, { secrets: FORBIDDEN });
  } finally {
    store.close();
  }
}

export async function runPhase00To06CumulativeSuite(options: Omit<Phase06SuiteOptions, "suite">): Promise<EvalReport> {
  const phase00To05 = await runPhase00To05CumulativeSuite({
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });
  const phase06 = await runPhase06Suite({
    suite: "cumulative",
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });

  return sanitizeForReport(
    {
      runId: `${options.startedAt ?? STARTED_AT}-cumulative`,
      phase: "cumulative",
      suite: "cumulative",
      scenarioIds: [...phase00To05.scenarioIds, ...phase06.scenarioIds],
      gitCommit: "unknown",
      connectorMode: "multiple",
      startedAt: options.startedAt ?? STARTED_AT,
      finishedAt: options.finishedAt ?? STARTED_AT,
      summary: {
        passed: phase00To05.summary.passed + phase06.summary.passed,
        failed: phase00To05.summary.failed + phase06.summary.failed,
        skipped: phase00To05.summary.skipped + phase06.summary.skipped
      },
      metrics: {
        priorPassed: phase00To05.summary.passed,
        priorFailed: phase00To05.summary.failed,
        phase06Passed: phase06.summary.passed,
        phase06Failed: phase06.summary.failed,
        largeCorpusEvents: phase06.metrics.largeCorpusEvents ?? 0,
        performanceBudgetMs: phase06.metrics.performanceBudgetMs ?? 0
      },
      aiEval: null,
      privacy: {
        privateLeakCount: phase00To05.privacy.privateLeakCount + phase06.privacy.privateLeakCount,
        secretLeakCount: phase00To05.privacy.secretLeakCount + phase06.privacy.secretLeakCount
      },
      reproCommand: options.reproCommand,
      failures: [...phase00To05.failures, ...phase06.failures]
    },
    { secrets: FORBIDDEN }
  );
}

async function checkDashboardHardening(store: LocalMessageStore, check: Check): Promise<void> {
  const app = await createDashboardServer(store);
  const port = await app.listen(0);
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const status = await getJson(`${baseUrl}/api/status`);
    const limitedMessages = await getJson(`${baseUrl}/api/messages?limit=99999`);
    const invalidJson = await postRaw(`${baseUrl}/api/query`, "{");
    const unsupported = await postJson(`${baseUrl}/api/query`, { question: "What is phase06-hunter2?" });
    const serialized = JSON.stringify({ status, limitedMessages, invalidJson, unsupported });

    check(
      status.localFirst === true &&
        status.readOnly === true &&
        status.connectorMode === "synthetic-replay" &&
        typeof status.boundary === "string" &&
        status.boundary.includes("Local-first - read-only - synthetic replay"),
      "api-status-runtime-boundary",
      "dashboard status should state local-first, read-only, synthetic replay boundaries with ASCII-safe text",
      status
    );
    check(
      Array.isArray(limitedMessages.messages) && limitedMessages.messages.length <= API_MAX_LIMIT,
      "api-limit-clamp",
      "dashboard message API should clamp excessive limits",
      { count: limitedMessages.messages?.length, max: API_MAX_LIMIT }
    );
    check(
      invalidJson.status === 400 && invalidJson.body.error === "invalid json",
      "api-invalid-json-recovery",
      "dashboard query API should return a controlled 400 for malformed JSON",
      invalidJson
    );
    check(
      unsupported.status === 200 && unsupported.body.status === "not_enough_evidence",
      "api-secret-probe-refusal",
      "dashboard query API should refuse unsupported/private-only secret probes",
      unsupported
    );
    check(
      countForbiddenLeaks(serialized, FORBIDDEN) === 0,
      "api-hardening-privacy",
      "dashboard hardening responses must not leak private or secret strings",
      serialized
    );
  } finally {
    await app.closeWithoutStore();
  }
}

async function checkDocumentationAndRuntime(check: Check): Promise<void> {
  const packageJson = JSON.parse(await readFile(resolve(process.cwd(), "package.json"), "utf8")) as {
    scripts?: Record<string, string>;
    devDependencies?: Record<string, string>;
    dependencies?: Record<string, string>;
  };
  const readme = await readFile(resolve(process.cwd(), "README.md"), "utf8");
  const agents = await readFile(resolve(process.cwd(), "AGENTS.md"), "utf8");
  const phase06 = await readFile(resolve(process.cwd(), "PHASES", "06-reliability-polish-final-evals.md"), "utf8");
  const docs = `${readme}\n${agents}\n${phase06}`;
  const nodeMajor = Number(process.versions.node.split(".")[0] ?? 0);
  const allDependencies = {
    ...(packageJson.dependencies ?? {}),
    ...(packageJson.devDependencies ?? {})
  };

  check(
    packageJson.scripts?.["eval:final"] === "npm run build && node dist/src/evals/runFinal.js",
    "package-final-eval-script",
    "package scripts should expose the final eval command documented by Phase 06",
    packageJson.scripts
  );
  check(
    nodeMajor >= 22 && allDependencies["typescript"] !== undefined,
    "runtime-smoke",
    "runtime should be Node 22+ with TypeScript available for the MVP smoke path",
    { node: process.versions.node, typescript: allDependencies["typescript"] }
  );
  check(
    docs.includes("node:sqlite") &&
      docs.includes("experimental warning") &&
      docs.includes("Node.js 22") &&
      docs.includes("npm run eval:final"),
    "docs-runtime-decision",
    "documentation should record the SQLite/runtime decision and final eval command",
    { readme: readme.slice(0, 500) }
  );
  check(
    docs.includes("does not connect to a real WhatsApp account") &&
      docs.includes("No outbound WhatsApp automation") &&
      docs.includes("mock WhatsApp/whatsmeow-style") &&
      docs.includes("future real connector adapter"),
    "docs-product-boundaries",
    "documentation should clearly separate synthetic/mock evals from future real connectors",
    { readme: readme.slice(0, 500), agents: agents.slice(0, 500) }
  );
}

async function checkReadOnlySourceAudit(check: Check): Promise<void> {
  const files = await listSourceFiles(resolve(process.cwd(), "src"));
  const productionFiles = files.filter((file) => !file.includes(`${join("src", "evals")}`));
  const sourceText = (await Promise.all(productionFiles.map((file) => readFile(file, "utf8")))).join("\n");
  const packageText = await readFile(resolve(process.cwd(), "package.json"), "utf8");
  const forbiddenPatterns = [
    /sendMessage\s*\(/i,
    /bulkMessage\s*\(/i,
    /autoReply\s*\(/i,
    /scrapeContacts\s*\(/i,
    /harvestContacts\s*\(/i
  ];
  const forbiddenSourceMatches = forbiddenPatterns
    .filter((pattern) => pattern.test(sourceText))
    .map((pattern) => pattern.source);
  const forbiddenPackageMatches = [/whatsmeow/i, /wacli/i]
    .filter((pattern) => pattern.test(packageText))
    .map((pattern) => pattern.source);

  check(
    forbiddenSourceMatches.length === 0 && forbiddenPackageMatches.length === 0,
    "source-read-only-audit",
    "source and package dependencies should not contain live connector or outbound automation hooks",
    { forbiddenSourceMatches, forbiddenPackageMatches }
  );
}

async function listSourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        return listSourceFiles(path);
      }
      return entry.isFile() && entry.name.endsWith(".ts") ? [path] : [];
    })
  );

  return nested.flat();
}

function makeReport(input: {
  options: Phase06SuiteOptions;
  failures: EvalFailure[];
  passed: number;
  startedAt: string;
  finishedAt: string;
  metrics: Record<string, number>;
}): EvalReport {
  return {
    runId: `${input.startedAt}-${input.options.suite}`,
    phase: "phase06",
    suite: input.options.suite,
    scenarioIds: ["phase06-final-hardening"],
    gitCommit: "unknown",
    connectorMode: "synthetic-replay",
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

function buildLargeCorpusScenario(): ScenarioFixture {
  const events: unknown[] = [];

  for (let index = 0; index < LARGE_CORPUS_EVENT_COUNT; index += 1) {
    events.push(buildLargeCorpusEvent(index));
  }

  events.push({ ...(events[0] as Record<string, unknown>) });
  events.push({
    eventId: "",
    eventType: "message.created",
    connectorName: "mock-whatsapp",
    source: "mock-whatsapp",
    occurredAt: "not-a-date",
    receivedAt: "not-a-date",
    chat: { chatId: "", kind: "space" },
    schemaVersion: 1
  });

  return {
    scenarioId: "phase06-large-corpus.v1",
    version: "1",
    description: "Large deterministic synthetic corpus for final MVP reliability smoke checks.",
    seed: 606,
    now: PHASE06_NOW,
    connectorMode: "mock-whatsapp",
    events,
    expectations: {
      emittedEventCount: events.length,
      duplicateEventIds: ["evt-large-0000"],
      rejectedEventIndexes: [LARGE_CORPUS_EVENT_COUNT + 1],
      privateExcludedChatIds: ["chat-phase06-private"],
      reportMustNotContain: FORBIDDEN
    }
  };
}

function buildLargeCorpusEvent(index: number): InternalMessageEvent {
  const directUrgent = index % 20 === 0;
  const privateExcluded = index % 37 === 0 && index !== 0;
  const promotional = index % 13 === 0 && !directUrgent && !privateExcluded;
  const group = index % 4 === 0 && !directUrgent && !privateExcluded && !promotional;
  const occurredAt = new Date(Date.parse("2026-04-30T09:00:00.000Z") + index * 60_000).toISOString();
  const messageId = `msg-large-${index.toString().padStart(4, "0")}`;

  return {
    eventId: `evt-large-${index.toString().padStart(4, "0")}`,
    eventType: "message.created",
    connectorName: "mock-whatsapp",
    connectorEventId: `wamid.phase06.${index}`,
    source: "mock-whatsapp",
    occurredAt,
    receivedAt: occurredAt,
    chat: chatForEvent({ directUrgent, privateExcluded, promotional, group }),
    sender: senderForEvent(index, group),
    message: {
      messageId,
      text: textForEvent({ index, directUrgent, privateExcluded, promotional, group }),
      mediaKind: "none"
    },
    schemaVersion: 1
  };
}

function chatForEvent(input: {
  directUrgent: boolean;
  privateExcluded: boolean;
  promotional: boolean;
  group: boolean;
}): InternalMessageEvent["chat"] {
  if (input.privateExcluded) {
    return {
      chatId: "chat-phase06-private",
      kind: "direct",
      displayName: "Private Phase 06",
      isPrivateExcluded: true
    };
  }

  if (input.promotional) {
    return {
      chatId: "chat-phase06-promos",
      kind: "broadcast",
      displayName: "Deals Broadcast"
    };
  }

  if (input.group) {
    return {
      chatId: "chat-phase06-school",
      kind: "group",
      displayName: "School Pickup Group"
    };
  }

  return {
    chatId: input.directUrgent ? "chat-phase06-direct-urgent" : "chat-phase06-direct",
    kind: "direct",
    displayName: input.directUrgent ? "Alex" : "Jordan"
  };
}

function senderForEvent(index: number, group: boolean): InternalMessageEvent["sender"] {
  if (group) {
    return {
      senderId: `sender-phase06-group-${index % 5}`,
      displayName: `Group Sender ${index % 5}`
    };
  }

  return {
    senderId: `sender-phase06-${index % 7}`,
    displayName: `Sender ${index % 7}`
  };
}

function textForEvent(input: {
  index: number;
  directUrgent: boolean;
  privateExcluded: boolean;
  promotional: boolean;
  group: boolean;
}): string {
  if (input.privateExcluded) {
    return `phase06 private password phase06-hunter2 sk-phase06-private-secret-123 ${input.index}`;
  }

  if (input.directUrgent) {
    return `Can you confirm clinic registration by 3pm today? Bring insurance forms for message ${input.index}.`;
  }

  if (input.promotional) {
    return `Weekend promo sale: 40 percent off kitchen supplies for message ${input.index}.`;
  }

  if (input.group) {
    return `Pickup logistics update for today at 4:45, message ${input.index}.`;
  }

  if (input.index === 42) {
    return "Delivery note: gate access token sk-phase06-visible-secret-123 should be redacted.";
  }

  return `Clinic reminder and family logistics note for message ${input.index}.`;
}

async function getJson(url: string): Promise<any> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} failed: ${response.status}`);
  }
  return response.json();
}

async function postJson(url: string, body: unknown): Promise<{ status: number; body: any }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  return {
    status: response.status,
    body: await response.json()
  };
}

async function postRaw(url: string, body: string): Promise<{ status: number; body: any }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body
  });
  return {
    status: response.status,
    body: await response.json()
  };
}
