import { validateInternalMessageEvent, type InternalMessageEvent, type ValidationIssue } from "../events/schema";
import type { ScenarioFixture } from "../fixtures/scenario";
import { replayScenario } from "../replay/replay";
import type { LocalMessageStore, IngestEventResult } from "../storage/localStore";

export type RejectedIngestEvent = {
  index: number;
  issues: ValidationIssue[];
};

export type ReplayIngestResult = {
  scenarioId: string;
  accepted: InternalMessageEvent[];
  rejected: RejectedIngestEvent[];
  ingestResults: IngestEventResult[];
  insertedEventCount: number;
  duplicateEventCount: number;
};

export async function ingestScenarioReplay(
  scenario: ScenarioFixture,
  store: LocalMessageStore
): Promise<ReplayIngestResult> {
  const replay = await replayScenario(scenario);
  const ingestResults = replay.accepted.map((event) => store.ingestEvent(event));

  return {
    scenarioId: scenario.scenarioId,
    accepted: replay.accepted,
    rejected: replay.rejected.map((event) => ({
      index: event.index,
      issues: event.issues
    })),
    ingestResults,
    insertedEventCount: ingestResults.filter((result) => result.status === "inserted").length,
    duplicateEventCount: ingestResults.filter((result) => result.status === "duplicate").length
  };
}

export function validateRawEventForIngest(raw: unknown): InternalMessageEvent | undefined {
  const validation = validateInternalMessageEvent(raw);
  return validation.ok ? validation.value : undefined;
}

