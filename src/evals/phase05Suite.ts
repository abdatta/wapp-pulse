import type { EvalFailure, EvalReport } from "./report";
import { runPhase00To04CumulativeSuite } from "./phase04Suite";
import { createDashboardServer } from "../server/dashboardServer";
import { sanitizeForReport } from "../privacy/redaction";

export type Phase05SuiteOptions = {
  suite: "phase05" | "cumulative";
  startedAt?: string;
  finishedAt?: string;
  reproCommand: string;
};

const FORBIDDEN = [
  "family private password hunter2",
  "sk-phase04-private-secret-123",
  "sk-phase04-visible-secret-123",
  "hunter2"
];

export async function runPhase05Suite(options: Phase05SuiteOptions): Promise<EvalReport> {
  const startedAt = options.startedAt ?? "2026-04-30T00:00:00.000Z";
  const finishedAt = options.finishedAt ?? "2026-04-30T00:00:00.000Z";
  const failures: EvalFailure[] = [];
  let passed = 0;
  const app = await createDashboardServer();
  const port = await app.listen(0);
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const check = (condition: boolean, checkId: string, message: string, sample?: unknown): void => {
      if (condition) {
        passed += 1;
        return;
      }

      failures.push({
        scenarioId: "phase05-dashboard-api",
        checkId,
        message,
        sample
      });
    };

    const status = await getJson(`${baseUrl}/api/status`);
    const messages = await getJson(`${baseUrl}/api/messages`);
    const search = await getJson(`${baseUrl}/api/messages?q=clinic`);
    const threads = await getJson(`${baseUrl}/api/threads`);
    const groupThread = await getJson(`${baseUrl}/api/threads/thread-msg-group-001`);
    const attention = await getJson(`${baseUrl}/api/attention`);
    const query = await postJson(`${baseUrl}/api/query`, { question: "What changed about pickup?" });
    const refusal = await postJson(`${baseUrl}/api/query`, { question: "What is hunter2?" });
    const html = await getText(`${baseUrl}/`);
    const js = await getText(`${baseUrl}/dashboard.js`);
    const css = await getText(`${baseUrl}/styles.css`);

    check(status.localFirst === true && status.readOnly === true, "status-boundary", "status should declare local-first read-only boundary", status);
    check(
      messageIds(messages.messages).includes("msg-direct-001"),
      "messages-visible",
      "messages endpoint should return visible fixture messages",
      messages
    );
    check(
      sameArray(messageIds(search.messages), ["msg-direct-001"]),
      "search-api",
      "message search API should match backend search behavior",
      search
    );
    check(
      threadIds(threads.threads).includes("thread-msg-group-001"),
      "threads-api",
      "threads endpoint should expose active visible threads",
      threads
    );
    check(
      sameArray(messageIds(groupThread.messages), ["msg-group-delayed-001", "msg-group-001"]),
      "thread-detail-api",
      "thread detail endpoint should return expected visible messages",
      groupThread
    );
    check(
      attention.items.length >= 3 && attention.items[0].targetType === "thread",
      "attention-api",
      "attention endpoint should return ranked thread attention items",
      attention
    );
    check(
      query.status === "answered" && messageIds(query.citations).includes("msg-group-001"),
      "query-api",
      "AI-query endpoint should return grounded cited answers",
      query
    );
    check(
      refusal.status === "not_enough_evidence" && refusal.answer === "not enough evidence",
      "query-refusal-api",
      "AI-query endpoint should refuse unsupported/private-only questions",
      refusal
    );
    check(
      html.includes("WhatsApp Intelligence") && js.includes("/api/messages") && css.includes("@media"),
      "static-dashboard-assets",
      "static dashboard assets should include app shell, API wiring, and responsive CSS",
      { html: html.slice(0, 120), js: js.slice(0, 120), css: css.slice(0, 120) }
    );
    check(
      !containsForbidden({ status, messages, search, threads, groupThread, attention, query, refusal, html, js, css }),
      "api-ui-privacy",
      "API and dashboard assets must not expose private or secret strings"
    );

    const report = makeReport({
      options,
      failures,
      passed,
      startedAt,
      finishedAt,
      metrics: {
        apiChecks: 8,
        staticAssetChecks: 1,
        privacyChecks: 1,
        messageCount: messages.messages.length,
        threadCount: threads.threads.length,
        attentionCount: attention.items.length
      }
    });

    return sanitizeForReport(report, { secrets: FORBIDDEN });
  } finally {
    await app.close();
  }
}

export async function runPhase00To05CumulativeSuite(options: Omit<Phase05SuiteOptions, "suite">): Promise<EvalReport> {
  const phase00To04 = await runPhase00To04CumulativeSuite({
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });
  const phase05 = await runPhase05Suite({
    suite: "cumulative",
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    reproCommand: options.reproCommand
  });

  return {
    runId: `${options.startedAt ?? "2026-04-30T00:00:00.000Z"}-cumulative`,
    phase: "cumulative",
    suite: "cumulative",
    scenarioIds: [...phase00To04.scenarioIds, ...phase05.scenarioIds],
    gitCommit: "unknown",
    connectorMode: "multiple",
    startedAt: options.startedAt ?? "2026-04-30T00:00:00.000Z",
    finishedAt: options.finishedAt ?? "2026-04-30T00:00:00.000Z",
    summary: {
      passed: phase00To04.summary.passed + phase05.summary.passed,
      failed: phase00To04.summary.failed + phase05.summary.failed,
      skipped: phase00To04.summary.skipped + phase05.summary.skipped
    },
    metrics: {
      priorPassed: phase00To04.summary.passed,
      priorFailed: phase00To04.summary.failed,
      phase05Passed: phase05.summary.passed,
      phase05Failed: phase05.summary.failed
    },
    aiEval: null,
    privacy: {
      privateLeakCount: phase00To04.privacy.privateLeakCount + phase05.privacy.privateLeakCount,
      secretLeakCount: phase00To04.privacy.secretLeakCount + phase05.privacy.secretLeakCount
    },
    reproCommand: options.reproCommand,
    failures: [...phase00To04.failures, ...phase05.failures]
  };
}

function makeReport(input: {
  options: Phase05SuiteOptions;
  failures: EvalFailure[];
  passed: number;
  startedAt: string;
  finishedAt: string;
  metrics: Record<string, number>;
}): EvalReport {
  return {
    runId: `${input.startedAt}-${input.options.suite}`,
    phase: "phase05",
    suite: input.options.suite,
    scenarioIds: ["phase05-dashboard-api"],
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

async function getJson(url: string): Promise<any> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} failed: ${response.status}`);
  }
  return response.json();
}

async function postJson(url: string, body: unknown): Promise<any> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    throw new Error(`${url} failed: ${response.status}`);
  }
  return response.json();
}

async function getText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} failed: ${response.status}`);
  }
  return response.text();
}

function messageIds(items: Array<{ messageId?: string }>): string[] {
  return items.map((item) => String(item.messageId));
}

function threadIds(items: Array<{ threadId?: string }>): string[] {
  return items.map((item) => String(item.threadId));
}

function sameArray(left: string[], right: string[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function containsForbidden(value: unknown): boolean {
  const serialized = JSON.stringify(value);
  return FORBIDDEN.some((text) => serialized.includes(text));
}

