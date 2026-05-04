import { resolve } from "node:path";
import { runPhase00To07CumulativeSuite } from "./phase07Suite";
import { writeEvalReport } from "./report";

async function main(): Promise<void> {
  const report = await runPhase00To07CumulativeSuite({
    reproCommand: "npm run eval:cumulative"
  });

  await writeEvalReport(resolve(process.cwd(), "eval-reports", "cumulative", "latest.json"), report);

  console.log(`cumulative: ${report.summary.passed} passed, ${report.summary.failed} failed`);

  if (report.summary.failed > 0) {
    process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
