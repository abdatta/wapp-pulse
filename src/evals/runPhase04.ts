import { resolve } from "node:path";
import { runPhase04Suite } from "./phase04Suite";
import { writeEvalReport } from "./report";

async function main(): Promise<void> {
  const report = await runPhase04Suite({
    suite: "phase04",
    reproCommand: "npm run eval:phase04"
  });

  await writeEvalReport(resolve(process.cwd(), "eval-reports", "phase04", "latest.json"), report);

  console.log(`phase04: ${report.summary.passed} passed, ${report.summary.failed} failed`);

  if (report.summary.failed > 0) {
    process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

