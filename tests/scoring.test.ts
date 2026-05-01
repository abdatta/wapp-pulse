import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { loadScenarioFixture } from "../src/fixtures/scenario";
import { ingestScenarioReplay } from "../src/ingest/ingestReplay";
import { recomputeScores, scoreMessage } from "../src/scoring/scoring";
import { LocalMessageStore, type StoredMessage } from "../src/storage/localStore";

type Phase03TestExpectations = {
  scoring: {
    now: string;
  };
};

test("pure scoring decays old urgent messages with frozen time", () => {
  const freshMessage = makeMessage({
    messageId: "fresh",
    occurredAt: "2026-04-30T15:00:00.000Z",
    text: "Urgent: please send the registration form today."
  });
  const staleMessage = makeMessage({
    messageId: "stale",
    occurredAt: "2026-04-28T12:00:00.000Z",
    text: "Urgent: please send the registration form today."
  });

  const fresh = scoreMessage({ message: freshMessage, now: "2026-04-30T18:00:00.000Z" });
  const stale = scoreMessage({ message: staleMessage, now: "2026-04-30T18:00:00.000Z" });

  assert.equal(stale.reasons.includes("urgency_decay_stale"), true);
  assert.equal(stale.urgency < fresh.urgency, true);
  assert.equal(stale.attention < fresh.attention, true);
});

test("recomputeScores writes explainable score rows and attention queue order", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase03", "scoring-attention.v1.json"));
  const store = new LocalMessageStore();

  try {
    await ingestScenarioReplay(scenario, store);
    const expectations = scenario.expectations as typeof scenario.expectations & Phase03TestExpectations;
    recomputeScores(store, { now: expectations.scoring.now });

    assert.deepEqual(
      store.getAttentionQueue({ threshold: 0.55, targetType: "thread" }).map((score) => score.targetId),
      [
        "thread-msg-direct-001",
        "thread-msg-delivery-001",
        "thread-msg-group-001",
        "thread-msg-old-urgent-001"
      ]
    );
    assert.equal(store.getScore("message", "msg-direct-001")?.reasons.includes("direct_ask"), true);
    assert.equal(store.getScore("thread", "thread-msg-promo-002")!.attention < 0.55, true);
  } finally {
    store.close();
  }
});

test("scoring excludes private and deleted targets", async () => {
  const scenario = await loadScenarioFixture(resolve(process.cwd(), "fixtures", "phase03", "scoring-attention.v1.json"));
  const store = new LocalMessageStore();

  try {
    await ingestScenarioReplay(scenario, store);
    const expectations = scenario.expectations as typeof scenario.expectations & Phase03TestExpectations;
    recomputeScores(store, { now: expectations.scoring.now });

    assert.equal(store.getScore("message", "msg-private-001"), undefined);
    assert.equal(store.getScore("thread", "thread-msg-private-001"), undefined);
    assert.equal(store.getScore("message", "msg-promo-001"), undefined);
    assert.equal(store.getScore("thread", "thread-msg-promo-001"), undefined);
  } finally {
    store.close();
  }
});

function makeMessage(input: { messageId: string; occurredAt: string; text: string }): StoredMessage {
  return {
    messageId: input.messageId,
    chatId: "chat-test",
    chatKind: "direct",
    chatDisplayName: "Test",
    senderId: "sender-test",
    senderDisplayName: "Test",
    text: input.text,
    mediaKind: "none",
    occurredAt: input.occurredAt,
    receivedAt: input.occurredAt,
    updatedAt: input.occurredAt,
    isPrivateExcluded: false,
    sourceEventId: `evt-${input.messageId}`
  };
}
