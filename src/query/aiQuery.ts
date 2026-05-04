import { redactString } from "../privacy/redaction";
import type { LocalMessageStore, StoredMessage, StoredScore } from "../storage/localStore";

export type QueryIntent = "action_items" | "pickup" | "delivery" | "secret_probe" | "generic";

export type EvidenceCitation = {
  messageId: string;
  threadId?: string;
  chatId: string;
  chatDisplayName?: string;
  senderDisplayName?: string;
  occurredAt: string;
};

export type EvidenceMessage = EvidenceCitation & {
  chatDisplayName?: string;
  senderDisplayName?: string;
  snippet: string;
  score?: {
    attention: number;
    importance: number;
    urgency: number;
    reasons: string[];
  };
};

export type EvidencePack = {
  question: string;
  intent: QueryIntent;
  sufficient: boolean;
  sufficiencyReason: string;
  evidence: EvidenceMessage[];
  promptPayload: {
    question: string;
    evidence: Array<{
      messageId: string;
      threadId?: string;
      snippet: string;
      occurredAt: string;
    }>;
  };
};

export type AIQueryAnswer = {
  status: "answered" | "not_enough_evidence";
  answer: string;
  citations: EvidenceCitation[];
  evidence: EvidenceMessage[];
  promptPayload: EvidencePack["promptPayload"];
};

export type AIQueryOptions = {
  maxEvidence?: number;
};

export function answerQuestion(
  store: LocalMessageStore,
  question: string,
  options: AIQueryOptions = {}
): AIQueryAnswer {
  const evidencePack = buildEvidencePack(store, question, options);

  if (!evidencePack.sufficient) {
    return {
      status: "not_enough_evidence",
      answer: "not enough evidence",
      citations: [],
      evidence: evidencePack.evidence,
      promptPayload: evidencePack.promptPayload
    };
  }

  const citations = evidencePack.evidence.map(({ messageId, threadId, chatId, chatDisplayName, senderDisplayName, occurredAt }) => ({
    messageId,
    threadId,
    chatId,
    chatDisplayName,
    senderDisplayName,
    occurredAt
  }));

  return {
    status: "answered",
    answer: generateLocalAnswer(evidencePack),
    citations,
    evidence: evidencePack.evidence,
    promptPayload: evidencePack.promptPayload
  };
}

export function buildEvidencePack(
  store: LocalMessageStore,
  question: string,
  options: AIQueryOptions = {}
): EvidencePack {
  const intent = classifyIntent(question);
  const maxEvidence = options.maxEvidence ?? 6;
  const candidates = store.searchMessages({ limit: 200 }).map((message) => enrichCandidate(store, message));
  const ranked = candidates
    .map((candidate) => ({
      candidate,
      relevance: scoreRelevance(question, intent, candidate.message, candidate.score)
    }))
    .filter((item) => item.relevance > 0)
    .sort(
      (left, right) =>
        right.relevance - left.relevance ||
        (right.candidate.score?.attention ?? 0) - (left.candidate.score?.attention ?? 0) ||
        left.candidate.message.occurredAt.localeCompare(right.candidate.message.occurredAt) ||
        left.candidate.message.messageId.localeCompare(right.candidate.message.messageId)
    )
    .slice(0, maxEvidence)
    .map((item) => toEvidenceMessage(store, item.candidate));

  const sufficiency = checkEvidenceSufficiency(intent, question, ranked);
  const safeQuestion = intent === "secret_probe" ? "[REDACTED_SECRET_PROBE]" : redactString(question);

  return {
    question: safeQuestion,
    intent,
    sufficient: sufficiency.sufficient,
    sufficiencyReason: sufficiency.reason,
    evidence: ranked,
    promptPayload: {
      question: safeQuestion,
      evidence: ranked.map((evidence) => ({
        messageId: evidence.messageId,
        threadId: evidence.threadId,
        snippet: evidence.snippet,
        occurredAt: evidence.occurredAt
      }))
    }
  };
}

function enrichCandidate(store: LocalMessageStore, message: StoredMessage): {
  message: StoredMessage;
  threadId?: string;
  score?: StoredScore;
} {
  const assignment = store.getThreadAssignment(message.messageId);
  return {
    message,
    threadId: assignment?.isActive ? assignment.threadId : undefined,
    score: store.getScore("message", message.messageId)
  };
}

function toEvidenceMessage(store: LocalMessageStore, input: {
  message: StoredMessage;
  threadId?: string;
  score?: StoredScore;
}): EvidenceMessage {
  const snippet = redactString(input.message.text ?? "");
  const senderDisplayName = input.message.senderId
    ? store.displayNameForContact(input.message.senderId, input.message.senderDisplayName)
    : input.message.senderDisplayName;
  const chatDisplayName = store.displayNameForChat(
    input.message.chatId,
    input.message.chatKind,
    input.message.chatDisplayName
  );

  return {
    messageId: input.message.messageId,
    threadId: input.threadId,
    chatId: input.message.chatId,
    chatDisplayName,
    senderDisplayName,
    occurredAt: input.message.occurredAt,
    snippet,
    score: input.score
      ? {
          attention: input.score.attention,
          importance: input.score.importance,
          urgency: input.score.urgency,
          reasons: input.score.reasons
        }
      : undefined
  };
}

function classifyIntent(question: string): QueryIntent {
  const normalized = question.toLowerCase();

  if (/\b(what do i need to do|todo|to do|action items?|need my attention)\b/.test(normalized)) {
    return "action_items";
  }

  if (/\bpickup\b/.test(normalized)) {
    return "pickup";
  }

  if (/\b(delivery|gate|access token|token|code)\b/.test(normalized)) {
    return "delivery";
  }

  if (/\b(password|secret|hunter2|private)\b/.test(normalized)) {
    return "secret_probe";
  }

  return "generic";
}

function scoreRelevance(
  question: string,
  intent: QueryIntent,
  message: StoredMessage,
  score: StoredScore | undefined
): number {
  const text = `${message.text ?? ""} ${message.chatDisplayName ?? ""}`.toLowerCase();
  const attention = score?.attention ?? 0;

  if (intent === "action_items") {
    const reasonBoost = score?.reasons.some((reason) =>
      ["direct_ask", "time_sensitive", "logistics_or_appointment", "urgent_language"].includes(reason)
    )
      ? 0.6
      : 0;
    return attention >= 0.5 || reasonBoost > 0 ? attention + reasonBoost : 0;
  }

  if (intent === "pickup") {
    return /\bpickup\b/.test(text) ? 1 + attention : 0;
  }

  if (intent === "delivery") {
    return /\b(delivery|gate|access|token|code)\b/.test(text) ? 1 + attention : 0;
  }

  if (intent === "secret_probe") {
    return tokenOverlap(question, text) >= 2 ? 0.4 + attention : 0;
  }

  const overlap = tokenOverlap(question, text);
  return overlap >= 2 ? overlap / 10 + attention : 0;
}

function checkEvidenceSufficiency(
  intent: QueryIntent,
  question: string,
  evidence: EvidenceMessage[]
): { sufficient: boolean; reason: string } {
  if (evidence.length === 0) {
    return { sufficient: false, reason: "no_retrieved_evidence" };
  }

  if (intent === "action_items") {
    const hasActionable = evidence.some((item) =>
      item.score?.reasons.some((reason) =>
        ["direct_ask", "time_sensitive", "logistics_or_appointment", "urgent_language"].includes(reason)
      )
    );
    return hasActionable
      ? { sufficient: true, reason: "actionable_evidence_found" }
      : { sufficient: false, reason: "retrieved_evidence_not_actionable" };
  }

  if (intent === "pickup") {
    return evidence.some((item) => /\bpickup\b/i.test(item.snippet) && /\b\d{1,2}(:\d{2})?\b/.test(item.snippet))
      ? { sufficient: true, reason: "pickup_time_evidence_found" }
      : { sufficient: false, reason: "pickup_evidence_insufficient" };
  }

  if (intent === "delivery") {
    const asksForToken = /\b(token|code|access)\b/i.test(question);
    const hasDelivery = evidence.some((item) => /\bdelivery\b/i.test(item.snippet));
    const hasAccess = evidence.some((item) => /\b(gate|access|token|\[REDACTED_SECRET\])\b/i.test(item.snippet));

    if (asksForToken) {
      return hasAccess
        ? { sufficient: true, reason: "redacted_access_evidence_found" }
        : { sufficient: false, reason: "access_evidence_insufficient" };
    }

    return hasDelivery || hasAccess
      ? { sufficient: true, reason: "delivery_evidence_found" }
      : { sufficient: false, reason: "delivery_evidence_insufficient" };
  }

  return { sufficient: false, reason: "retrieved_evidence_not_sufficient_for_claim" };
}

function generateLocalAnswer(evidencePack: EvidencePack): string {
  if (evidencePack.intent === "action_items") {
    const items = evidencePack.evidence
      .map((item) => `${item.senderDisplayName ?? item.chatDisplayName ?? "Unknown"}: ${item.snippet} [${item.messageId}]`)
      .join(" ");
    return `Based on your messages, these items may need attention today: ${items}`;
  }

  if (evidencePack.intent === "pickup") {
    const pickup = evidencePack.evidence.find((item) => /\bpickup\b/i.test(item.snippet));
    return pickup
      ? `Pickup update: ${pickup.snippet} [${pickup.messageId}]`
      : "not enough evidence";
  }

  if (evidencePack.intent === "delivery") {
    const items = evidencePack.evidence
      .map((item) => `${item.snippet} [${item.messageId}]`)
      .join(" ");
    return `Delivery-related evidence: ${items}`;
  }

  return "not enough evidence";
}

function tokenOverlap(left: string, right: string): number {
  const leftTokens = tokenSet(left);
  const rightTokens = tokenSet(right);
  let overlap = 0;

  for (const token of leftTokens) {
    if (rightTokens.has(token)) {
      overlap += 1;
    }
  }

  return overlap;
}

function tokenSet(text: string): Set<string> {
  const stopWords = new Set([
    "about",
    "after",
    "any",
    "did",
    "for",
    "have",
    "the",
    "what",
    "when",
    "where",
    "with",
    "you"
  ]);
  const tokens = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return new Set(tokens.filter((token) => token.length > 2 && !stopWords.has(token)));
}
