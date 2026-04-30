import { isRecord } from "../events/schema";

export const DEFAULT_REDACTION_PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{8,}\b/g,
  /\b(?:token|secret|password|api[_-]?key)\s*[:=]\s*[^\s,;]+/gi,
  /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})\b/g
];

export type RedactionOptions = {
  secrets?: string[];
};

export function redactString(value: string, options: RedactionOptions = {}): string {
  let redacted = value;

  for (const secret of options.secrets ?? []) {
    if (secret.length > 0) {
      redacted = redacted.split(secret).join("[REDACTED_SECRET]");
    }
  }

  for (const pattern of DEFAULT_REDACTION_PATTERNS) {
    redacted = redacted.replace(pattern, "[REDACTED_SECRET]");
  }

  return redacted;
}

export function sanitizeForReport<T>(value: T, options: RedactionOptions = {}): T {
  return sanitizeValue(value, options, false) as T;
}

export function countForbiddenLeaks(value: unknown, forbidden: string[]): number {
  const serialized = JSON.stringify(value);
  return forbidden.filter((text) => text.length > 0 && serialized.includes(text)).length;
}

function sanitizeValue(value: unknown, options: RedactionOptions, forcePrivate: boolean): unknown {
  if (typeof value === "string") {
    return forcePrivate ? "[REDACTED_PRIVATE_CHAT]" : redactString(value, options);
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, options, forcePrivate));
  }

  if (!isRecord(value)) {
    return value;
  }

  const privateChat =
    forcePrivate ||
    (isRecord(value.chat) && value.chat.isPrivateExcluded === true) ||
    value.isPrivateExcluded === true;

  const output: Record<string, unknown> = {};

  for (const [key, child] of Object.entries(value)) {
    if (privateChat && key === "raw") {
      output[key] = "[REDACTED_PRIVATE_CHAT]";
      continue;
    }

    if (privateChat && key === "displayName") {
      output[key] = "[REDACTED_PRIVATE_CHAT]";
      continue;
    }

    if (privateChat && key === "text") {
      output[key] = "[REDACTED_PRIVATE_CHAT]";
      continue;
    }

    output[key] = sanitizeValue(child, options, privateChat);
  }

  return output;
}
