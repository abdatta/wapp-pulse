import { resolve } from "node:path";
import { runPhase04AiEvalSuite } from "./phase04Suite";
import { writeEvalReport } from "./report";

async function main(): Promise<void> {
  const report = await runPhase04AiEvalSuite({
    suite: "ai",
    reproCommand: "npm run eval:ai"
  });

  await writeEvalReport(resolve(process.cwd(), "eval-reports", "ai", "latest.json"), report);

  console.log(`ai: ${report.summary.passed} passed, ${report.summary.failed} failed`);

  if (report.summary.failed > 0) {
    process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

