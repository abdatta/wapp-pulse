import { MockWhatsAppConnector } from "../connectors/mockWhatsApp";
import { validateInternalMessageEvent, type InternalMessageEvent, type ValidationIssue } from "../events/schema";
import type { ScenarioFixture } from "../fixtures/scenario";
import type { ReplayOptions } from "../connectors/connector";

export type RejectedReplayEvent = {
  index: number;
  issues: ValidationIssue[];
  raw: unknown;
};

export type ReplayResult = {
  scenarioId: string;
  emitted: unknown[];
  accepted: InternalMessageEvent[];
  rejected: RejectedReplayEvent[];
  duplicateEventIds: string[];
};

export async function replayScenario(
  scenario: ScenarioFixture,
  options: ReplayOptions = {}
): Promise<ReplayResult> {
  const connector = new MockWhatsAppConnector(scenario);
  const emitted: unknown[] = [];
  const accepted: InternalMessageEvent[] = [];
  const rejected: RejectedReplayEvent[] = [];
  const seen = new Set<string>();
  const duplicateEventIds = new Set<string>();

  let index = 0;

  for await (const rawEvent of connector.replay(options)) {
    emitted.push(rawEvent);
    const validation = validateInternalMessageEvent(rawEvent);

    if (validation.ok) {
      if (seen.has(validation.value.eventId)) {
        duplicateEventIds.add(validation.value.eventId);
      }

      seen.add(validation.value.eventId);
      accepted.push(validation.value);
    } else {
      rejected.push({ index, issues: validation.issues, raw: rawEvent });
    }

    index += 1;
  }

  return {
    scenarioId: scenario.scenarioId,
    emitted,
    accepted,
    rejected,
    duplicateEventIds: Array.from(duplicateEventIds).sort()
  };
}

