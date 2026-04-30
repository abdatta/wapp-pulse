import { readFile } from "node:fs/promises";
import { isRecord, type MessageEventType, type ValidationIssue, type ValidationResult } from "../events/schema";

export type ScenarioExpectations = {
  acceptedEventIds?: string[];
  rejectedEventIndexes?: number[];
  duplicateEventIds?: string[];
  privateExcludedChatIds?: string[];
  requiredEventTypes?: MessageEventType[];
  reportMustNotContain?: string[];
  emittedEventCount?: number;
};

export type ScenarioFixture = {
  scenarioId: string;
  version: string;
  description: string;
  seed: number;
  now: string;
  connectorMode: "synthetic-replay" | "mock-whatsapp";
  events: unknown[];
  expectations: ScenarioExpectations;
};

export async function loadScenarioFixture(path: string): Promise<ScenarioFixture> {
  const raw = await readFile(path, "utf8");
  const parsed = JSON.parse(raw) as unknown;
  const result = validateScenarioFixture(parsed);

  if (!result.ok) {
    const details = result.issues.map((issue) => `${issue.path}: ${issue.message}`).join("; ");
    throw new Error(`invalid scenario fixture ${path}: ${details}`);
  }

  return result.value;
}

export function validateScenarioFixture(input: unknown): ValidationResult<ScenarioFixture> {
  const issues: ValidationIssue[] = [];

  if (!isRecord(input)) {
    return { ok: false, issues: [{ path: "$", message: "scenario must be an object" }] };
  }

  requireNonEmptyString(input, "scenarioId", issues);
  requireNonEmptyString(input, "version", issues);
  requireNonEmptyString(input, "description", issues);
  requireNumber(input, "seed", issues);
  requireIsoDate(input, "now", issues);

  if (input.connectorMode !== "synthetic-replay" && input.connectorMode !== "mock-whatsapp") {
    issues.push({
      path: "connectorMode",
      message: "must be synthetic-replay or mock-whatsapp"
    });
  }

  if (!Array.isArray(input.events)) {
    issues.push({ path: "events", message: "must be an array" });
  }

  if (!isRecord(input.expectations)) {
    issues.push({ path: "expectations", message: "must be an object" });
  } else {
    optionalStringArray(input.expectations, "acceptedEventIds", issues, "expectations.");
    optionalNumberArray(input.expectations, "rejectedEventIndexes", issues, "expectations.");
    optionalStringArray(input.expectations, "duplicateEventIds", issues, "expectations.");
    optionalStringArray(input.expectations, "privateExcludedChatIds", issues, "expectations.");
    optionalStringArray(input.expectations, "requiredEventTypes", issues, "expectations.");
    optionalStringArray(input.expectations, "reportMustNotContain", issues, "expectations.");
    optionalNumber(input.expectations, "emittedEventCount", issues, "expectations.");
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return { ok: true, value: input as ScenarioFixture };
}

function requireNonEmptyString(record: Record<string, unknown>, key: string, issues: ValidationIssue[]): void {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    issues.push({ path: key, message: "must be a non-empty string" });
  }
}

function requireNumber(record: Record<string, unknown>, key: string, issues: ValidationIssue[]): void {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    issues.push({ path: key, message: "must be a finite number" });
  }
}

function optionalNumber(
  record: Record<string, unknown>,
  key: string,
  issues: ValidationIssue[],
  prefix = ""
): void {
  const value = record[key];
  if (value !== undefined && (typeof value !== "number" || !Number.isFinite(value))) {
    issues.push({ path: `${prefix}${key}`, message: "must be a finite number when provided" });
  }
}

function requireIsoDate(record: Record<string, unknown>, key: string, issues: ValidationIssue[]): void {
  const value = record[key];
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    issues.push({ path: key, message: "must be an ISO-8601 date string" });
  }
}

function optionalStringArray(
  record: Record<string, unknown>,
  key: string,
  issues: ValidationIssue[],
  prefix = ""
): void {
  const value = record[key];
  if (value !== undefined && (!Array.isArray(value) || value.some((item) => typeof item !== "string"))) {
    issues.push({ path: `${prefix}${key}`, message: "must be a string array when provided" });
  }
}

function optionalNumberArray(
  record: Record<string, unknown>,
  key: string,
  issues: ValidationIssue[],
  prefix = ""
): void {
  const value = record[key];
  if (value !== undefined && (!Array.isArray(value) || value.some((item) => typeof item !== "number"))) {
    issues.push({ path: `${prefix}${key}`, message: "must be a number array when provided" });
  }
}

