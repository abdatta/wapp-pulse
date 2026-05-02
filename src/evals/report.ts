import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { sanitizeForReport, type RedactionOptions } from "../privacy/redaction";

export type EvalFailure = {
  scenarioId: string;
  checkId: string;
  message: string;
  sample?: unknown;
};

export type EvalReport = {
  runId: string;
  phase: string;
  suite: string;
  scenarioIds: string[];
  gitCommit: string;
  connectorMode: string;
  startedAt: string;
  finishedAt: string;
  summary: {
    passed: number;
    failed: number;
    skipped: number;
  };
  metrics: Record<string, number>;
  aiEval: null | Record<string, unknown>;
  privacy: {
    privateLeakCount: number;
    secretLeakCount: number;
  };
  reproCommand: string;
  failures: EvalFailure[];
  samples?: Record<string, unknown>;
};

export async function writeEvalReport(path: string, report: EvalReport, options: RedactionOptions = {}): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const safeReport = sanitizeForReport(report, options);
  await writeFile(path, `${JSON.stringify(safeReport, null, 2)}\n`, "utf8");
}
