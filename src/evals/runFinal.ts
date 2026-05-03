import { resolve } from "node:path";
import { runPhase06Suite } from "./phase06Suite";
import { writeEvalReport } from "./report";

async function main(): Promise<void> {
  const report = await runPhase06Suite({
    suite: "final",
    reproCommand: "npm run eval:final"
  });

  await writeEvalReport(resolve(process.cwd(), "eval-reports", "final", "latest.json"), report);

  console.log(`final: ${report.summary.passed} passed, ${report.summary.failed} failed`);

  if (report.summary.failed > 0) {
    process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
