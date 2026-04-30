export const MESSAGE_EVENT_TYPES = [
  "message.created",
  "message.edited",
  "message.deleted",
  "message.reaction",
  "delivery.received",
  "connector.replay_marker"
] as const;

export type MessageEventType = (typeof MESSAGE_EVENT_TYPES)[number];

export const CHAT_KINDS = ["direct", "group", "broadcast", "unknown"] as const;

export type ChatKind = (typeof CHAT_KINDS)[number];

export const EVENT_SOURCES = [
  "synthetic-fixture",
  "mock-whatsapp",
  "future-real-adapter"
] as const;

export type EventSource = (typeof EVENT_SOURCES)[number];

export const MEDIA_KINDS = [
  "none",
  "image",
  "audio",
  "video",
  "document",
  "sticker",
  "unknown"
] as const;

export type MediaKind = (typeof MEDIA_KINDS)[number];

export type InternalMessageEvent = {
  eventId: string;
  eventType: MessageEventType;
  connectorName: string;
  connectorEventId?: string;
  source: EventSource;
  occurredAt: string;
  receivedAt: string;
  chat: {
    chatId: string;
    kind: ChatKind;
    displayName?: string;
    isPrivateExcluded?: boolean;
  };
  sender?: {
    senderId: string;
    displayName?: string;
    isUser?: boolean;
  };
  message?: {
    messageId: string;
    text?: string;
    mediaKind?: MediaKind;
    quotedMessageId?: string;
    editedMessageId?: string;
    deletedMessageId?: string;
  };
  raw?: unknown;
  schemaVersion: number;
};

export type ValidationIssue = {
  path: string;
  message: string;
};

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; issues: ValidationIssue[] };

const messageEventTypeSet = new Set<string>(MESSAGE_EVENT_TYPES);
const chatKindSet = new Set<string>(CHAT_KINDS);
const sourceSet = new Set<string>(EVENT_SOURCES);
const mediaKindSet = new Set<string>(MEDIA_KINDS);

export function validateInternalMessageEvent(input: unknown): ValidationResult<InternalMessageEvent> {
  const issues: ValidationIssue[] = [];

  if (!isRecord(input)) {
    return {
      ok: false,
      issues: [{ path: "$", message: "event must be an object" }]
    };
  }

  requireNonEmptyString(input, "eventId", issues);
  requireEnum(input, "eventType", messageEventTypeSet, issues);
  requireNonEmptyString(input, "connectorName", issues);
  optionalString(input, "connectorEventId", issues);
  requireEnum(input, "source", sourceSet, issues);
  requireIsoDate(input, "occurredAt", issues);
  requireIsoDate(input, "receivedAt", issues);
  requirePositiveInteger(input, "schemaVersion", issues);

  if (!isRecord(input.chat)) {
    issues.push({ path: "chat", message: "chat must be an object" });
  } else {
    requireNonEmptyString(input.chat, "chatId", issues, "chat.");
    requireEnum(input.chat, "kind", chatKindSet, issues, "chat.");
    optionalString(input.chat, "displayName", issues, "chat.");
    optionalBoolean(input.chat, "isPrivateExcluded", issues, "chat.");
  }

  if (input.sender !== undefined) {
    if (!isRecord(input.sender)) {
      issues.push({ path: "sender", message: "sender must be an object when provided" });
    } else {
      requireNonEmptyString(input.sender, "senderId", issues, "sender.");
      optionalString(input.sender, "displayName", issues, "sender.");
      optionalBoolean(input.sender, "isUser", issues, "sender.");
    }
  }

  if (input.message !== undefined) {
    if (!isRecord(input.message)) {
      issues.push({ path: "message", message: "message must be an object when provided" });
    } else {
      requireNonEmptyString(input.message, "messageId", issues, "message.");
      optionalString(input.message, "text", issues, "message.");
      optionalEnum(input.message, "mediaKind", mediaKindSet, issues, "message.");
      optionalString(input.message, "quotedMessageId", issues, "message.");
      optionalString(input.message, "editedMessageId", issues, "message.");
      optionalString(input.message, "deletedMessageId", issues, "message.");
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return { ok: true, value: input as InternalMessageEvent };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireNonEmptyString(
  record: Record<string, unknown>,
  key: string,
  issues: ValidationIssue[],
  prefix = ""
): void {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    issues.push({ path: `${prefix}${key}`, message: "must be a non-empty string" });
  }
}

function optionalString(
  record: Record<string, unknown>,
  key: string,
  issues: ValidationIssue[],
  prefix = ""
): void {
  const value = record[key];
  if (value !== undefined && typeof value !== "string") {
    issues.push({ path: `${prefix}${key}`, message: "must be a string when provided" });
  }
}

function optionalBoolean(
  record: Record<string, unknown>,
  key: string,
  issues: ValidationIssue[],
  prefix = ""
): void {
  const value = record[key];
  if (value !== undefined && typeof value !== "boolean") {
    issues.push({ path: `${prefix}${key}`, message: "must be a boolean when provided" });
  }
}

function requireEnum(
  record: Record<string, unknown>,
  key: string,
  allowed: Set<string>,
  issues: ValidationIssue[],
  prefix = ""
): void {
  const value = record[key];
  if (typeof value !== "string" || !allowed.has(value)) {
    issues.push({
      path: `${prefix}${key}`,
      message: `must be one of: ${Array.from(allowed).join(", ")}`
    });
  }
}

function optionalEnum(
  record: Record<string, unknown>,
  key: string,
  allowed: Set<string>,
  issues: ValidationIssue[],
  prefix = ""
): void {
  const value = record[key];
  if (value !== undefined && (typeof value !== "string" || !allowed.has(value))) {
    issues.push({
      path: `${prefix}${key}`,
      message: `must be one of: ${Array.from(allowed).join(", ")}`
    });
  }
}

function requireIsoDate(
  record: Record<string, unknown>,
  key: string,
  issues: ValidationIssue[]
): void {
  const value = record[key];
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    issues.push({ path: key, message: "must be an ISO-8601 date string" });
  }
}

function requirePositiveInteger(
  record: Record<string, unknown>,
  key: string,
  issues: ValidationIssue[]
): void {
  const value = record[key];
  if (!Number.isInteger(value) || (value as number) < 1) {
    issues.push({ path: key, message: "must be a positive integer" });
  }
}

