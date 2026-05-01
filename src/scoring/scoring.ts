import type { LocalMessageStore, StoredMessage, StoredScore, StoredThread } from "../storage/localStore";

export type ScoreInput = {
  message: StoredMessage;
  thread?: StoredThread;
  now: string;
};

export type ScoreBreakdown = {
  importance: number;
  urgency: number;
  attention: number;
  confidence: number;
  reasons: string[];
};

export type ScoreStoreOptions = {
  now: string;
};

export function scoreMessage(input: ScoreInput): ScoreBreakdown {
  const text = input.message.text?.toLowerCase() ?? "";
  const reasons = new Set<string>();
  let importance = 0.12;
  let urgency = 0.05;
  let confidence = 0.66;

  if (input.message.chatKind === "direct") {
    importance += 0.12;
    reasons.add("direct_chat");
  }

  if (containsDirectAsk(text)) {
    importance += 0.28;
    urgency += 0.16;
    confidence += 0.08;
    reasons.add("direct_ask");
  }

  if (containsTimeSignal(text)) {
    importance += 0.18;
    urgency += 0.42;
    confidence += 0.08;
    reasons.add("time_sensitive");
  }

  if (containsAppointmentOrLogisticsSignal(text)) {
    importance += 0.18;
    urgency += 0.22;
    confidence += 0.05;
    reasons.add("logistics_or_appointment");
  }

  if (containsUrgentSignal(text)) {
    importance += 0.2;
    urgency += 0.3;
    confidence += 0.05;
    reasons.add("urgent_language");
  }

  if (input.thread && input.thread.activeMessageCount > 1) {
    importance += 0.08;
    reasons.add("active_thread");
  }

  if (isPromotional(input.message, text)) {
    importance -= 0.32;
    urgency -= 0.3;
    confidence += 0.06;
    reasons.add("noise_promotional");
  }

  const ageHours = Math.max(0, (Date.parse(input.now) - Date.parse(input.message.occurredAt)) / 3_600_000);
  if (ageHours > 48) {
    urgency *= 0.2;
    reasons.add("urgency_decay_stale");
  } else if (ageHours > 24) {
    urgency *= 0.4;
    reasons.add("urgency_decay_stale");
  } else if (ageHours > 8) {
    urgency *= 0.72;
    reasons.add("urgency_decay_aging");
  }

  importance = clamp01(importance);
  urgency = clamp01(urgency);
  confidence = clamp01(confidence);
  const attention = clamp01(0.45 * importance + 0.55 * urgency);

  if (reasons.size === 0) {
    reasons.add("baseline");
  }

  return {
    importance: round3(importance),
    urgency: round3(urgency),
    attention: round3(attention),
    confidence: round3(confidence),
    reasons: Array.from(reasons).sort()
  };
}

export function scoreThread(thread: StoredThread, messageScores: StoredScore[], now: string): StoredScore {
  const maxAttentionScore = [...messageScores].sort(
    (left, right) =>
      right.attention - left.attention ||
      right.urgency - left.urgency ||
      right.importance - left.importance ||
      left.targetId.localeCompare(right.targetId)
  )[0];

  const importance =
    messageScores.length === 0
      ? 0
      : Math.min(1, Math.max(...messageScores.map((score) => score.importance)) + threadBonus(thread));
  const urgency = messageScores.length === 0 ? 0 : Math.max(...messageScores.map((score) => score.urgency));
  const confidence =
    messageScores.length === 0
      ? 0
      : messageScores.reduce((total, score) => total + score.confidence, 0) / messageScores.length;
  const reasons = unique([
    "thread_aggregate",
    ...thread.rationale,
    ...(maxAttentionScore?.reasons ?? [])
  ]);

  return {
    targetType: "thread",
    targetId: thread.threadId,
    importance: round3(importance),
    urgency: round3(urgency),
    attention: round3(0.45 * importance + 0.55 * urgency),
    confidence: round3(confidence),
    reasons,
    scoredAt: now
  };
}

export function recomputeScores(store: LocalMessageStore, options: ScoreStoreOptions): StoredScore[] {
  const messageScores: StoredScore[] = [];
  const threadScores: StoredScore[] = [];
  const messages = store.searchMessages();

  for (const message of messages) {
    const assignment = store.getThreadAssignment(message.messageId);
    const thread = assignment ? store.getThread(assignment.threadId) : undefined;
    const score = scoreMessage({ message, thread, now: options.now });

    messageScores.push({
      targetType: "message",
      targetId: message.messageId,
      ...score,
      scoredAt: options.now
    });
  }

  for (const thread of store.listThreads(true)) {
    const threadMessageIds = new Set(store.getThreadMessageIds(thread.threadId));
    const scoresForThread = messageScores.filter((score) => threadMessageIds.has(score.targetId));

    if (scoresForThread.length > 0) {
      threadScores.push(scoreThread(thread, scoresForThread, options.now));
    }
  }

  const allScores = [...messageScores, ...threadScores];
  store.replaceScores(allScores);
  return allScores;
}

function containsDirectAsk(text: string): boolean {
  return /\b(can you|could you|please|need you|reply|send|call|remind)\b/i.test(text);
}

function containsTimeSignal(text: string): boolean {
  return /\b(today|tomorrow|tonight|asap|urgent|deadline|by \d{1,2}(:\d{2})?\s?(am|pm)|\d{1,2}(:\d{2})?\s?(am|pm))\b/i.test(text);
}

function containsAppointmentOrLogisticsSignal(text: string): boolean {
  return /\b(clinic|doctor|appointment|pickup|delivery|arrives|gate|forms?|insurance|registration)\b/i.test(text);
}

function containsUrgentSignal(text: string): boolean {
  return /\b(urgent|asap|deadline|important)\b/i.test(text);
}

function isPromotional(message: StoredMessage, text: string): boolean {
  return (
    message.chatKind === "broadcast" ||
    /promo|deals?|sale|discount|off everything|rewards points|kitchen supplies/i.test(
      `${message.chatId} ${message.chatDisplayName ?? ""} ${text}`
    )
  );
}

function threadBonus(thread: StoredThread): number {
  return thread.activeMessageCount > 1 ? 0.06 : 0;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values)).sort();
}
