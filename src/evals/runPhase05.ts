import { resolve } from "node:path";
import { runPhase05Suite } from "./phase05Suite";
import { writeEvalReport } from "./report";

async function main(): Promise<void> {
  const report = await runPhase05Suite({
    suite: "phase05",
    reproCommand: "npm run eval:phase05"
  });

  await writeEvalReport(resolve(process.cwd(), "eval-reports", "phase05", "latest.json"), report);

  console.log(`phase05: ${report.summary.passed} passed, ${report.summary.failed} failed`);

  if (report.summary.failed > 0) {
    process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

