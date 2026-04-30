import { resolve } from "node:path";
import { runPhase02Suite } from "./phase02Suite";
import { writeEvalReport } from "./report";

async function main(): Promise<void> {
  const report = await runPhase02Suite({
    suite: "phase02",
    reproCommand: "npm run eval:phase02"
  });

  await writeEvalReport(resolve(process.cwd(), "eval-reports", "phase02", "latest.json"), report);

  console.log(`phase02: ${report.summary.passed} passed, ${report.summary.failed} failed`);

  if (report.summary.failed > 0) {
    process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

