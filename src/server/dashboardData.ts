import { resolve } from "node:path";
import { loadScenarioFixture } from "../fixtures/scenario";
import { ingestScenarioReplay } from "../ingest/ingestReplay";
import { redactString } from "../privacy/redaction";
import { recomputeScores } from "../scoring/scoring";
import {
  LocalMessageStore,
  type StoredMessage,
  type StoredScore,
  type StoredThread,
  type ThreadStakeholder
} from "../storage/localStore";

export type DashboardSeedOptions = {
  fixturePath?: string;
  now?: string;
};

export type DashboardMessage = {
  messageId: string;
  chatId: string;
  chatDisplayName?: string;
  senderDisplayName?: string;
  text?: string;
  occurredAt: string;
  threadId?: string;
  score?: StoredScore;
};

export type DashboardThread = StoredThread & {
  messageIds: string[];
  stakeholders: ThreadStakeholder[];
  score?: StoredScore;
};

export type DashboardAttentionItem = StoredScore & {
  thread?: DashboardThread;
};

type SeedExpectations = {
  query?: {
    now?: string;
  };
};

export async function createSeededDashboardStore(options: DashboardSeedOptions = {}): Promise<LocalMessageStore> {
  const scenario = await loadScenarioFixture(
    options.fixturePath ?? resolve(process.cwd(), "fixtures", "phase04", "ai-query.v1.json")
  );
  const expectations = scenario.expectations as typeof scenario.expectations & SeedExpectations;
  const store = new LocalMessageStore();

  await ingestScenarioReplay(scenario, store);
  recomputeScores(store, {
    now: options.now ?? expectations.query?.now ?? scenario.now
  });

  return store;
}

export function toDashboardMessage(store: LocalMessageStore, message: StoredMessage): DashboardMessage {
  const assignment = store.getThreadAssignment(message.messageId);
  const score = store.getScore("message", message.messageId);

  return {
    messageId: message.messageId,
    chatId: message.chatId,
    chatDisplayName: store.displayNameForChat(message.chatId, message.chatKind, message.chatDisplayName),
    senderDisplayName: message.senderId
      ? store.displayNameForContact(message.senderId, message.senderDisplayName)
      : message.senderDisplayName,
    text: message.text ? redactString(message.text) : undefined,
    occurredAt: message.occurredAt,
    threadId: assignment?.isActive ? assignment.threadId : undefined,
    score
  };
}

export function toDashboardThread(store: LocalMessageStore, thread: StoredThread): DashboardThread {
  return {
    ...thread,
    title: redactString(thread.title),
    messageIds: store.getThreadMessageIds(thread.threadId),
    stakeholders: store.getThreadStakeholders(thread.threadId),
    score: store.getScore("thread", thread.threadId)
  };
}

export function toDashboardAttentionItem(store: LocalMessageStore, score: StoredScore): DashboardAttentionItem {
  return {
    ...score,
    thread: score.targetType === "thread" ? maybeThread(store, score.targetId) : undefined
  };
}

function maybeThread(store: LocalMessageStore, threadId: string): DashboardThread | undefined {
  const thread = store.getThread(threadId);
  return thread ? toDashboardThread(store, thread) : undefined;
}
