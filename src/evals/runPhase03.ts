import { resolve } from "node:path";
import { runPhase03Suite } from "./phase03Suite";
import { writeEvalReport } from "./report";

async function main(): Promise<void> {
  const report = await runPhase03Suite({
    suite: "phase03",
    reproCommand: "npm run eval:phase03"
  });

  await writeEvalReport(resolve(process.cwd(), "eval-reports", "phase03", "latest.json"), report);

  console.log(`phase03: ${report.summary.passed} passed, ${report.summary.failed} failed`);

  if (report.summary.failed > 0) {
    process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

