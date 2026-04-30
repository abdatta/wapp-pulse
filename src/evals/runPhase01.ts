import { resolve } from "node:path";
import { runPhase01Suite } from "./phase01Suite";
import { writeEvalReport } from "./report";

async function main(): Promise<void> {
  const report = await runPhase01Suite({
    suite: "phase01",
    reproCommand: "npm run eval:phase01"
  });

  await writeEvalReport(resolve(process.cwd(), "eval-reports", "phase01", "latest.json"), report);

  console.log(`phase01: ${report.summary.passed} passed, ${report.summary.failed} failed`);

  if (report.summary.failed > 0) {
    process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

