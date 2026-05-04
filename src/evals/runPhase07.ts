import { resolve } from "node:path";
import { runPhase07Suite } from "./phase07Suite";
import { writeEvalReport } from "./report";

async function main(): Promise<void> {
  const report = await runPhase07Suite({
    suite: "phase07",
    reproCommand: "npm run eval:phase07"
  });

  await writeEvalReport(resolve(process.cwd(), "eval-reports", "phase07", "latest.json"), report);

  console.log(`phase07: ${report.summary.passed} passed, ${report.summary.failed} failed`);

  if (report.summary.failed > 0) {
    process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
