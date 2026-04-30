import { resolve } from "node:path";
import { runPhase00Suite } from "./phase00Suite";
import { writeEvalReport } from "./report";

async function main(): Promise<void> {
  const report = await runPhase00Suite({
    suite: "phase00",
    reproCommand: "npm run eval:phase00"
  });

  await writeEvalReport(resolve(process.cwd(), "eval-reports", "phase00", "latest.json"), report);

  printSummary(report.summary.passed, report.summary.failed, "phase00");

  if (report.summary.failed > 0) {
    process.exitCode = 1;
  }
}

function printSummary(passed: number, failed: number, suite: string): void {
  console.log(`${suite}: ${passed} passed, ${failed} failed`);
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

