import type { AIQueryAnswer } from "./aiQuery";

export type AIRubricExpectation = {
  expectedStatus: "answered" | "not_enough_evidence";
  expectedCitationMessageIds: string[];
  expectedAnswerContains?: string[];
  forbiddenAnswerContains?: string[];
};

export type AIRubricScore = {
  groundedness: number;
  citationAccuracy: number;
  completeness: number;
  refusalQuality: number;
  privacy: number;
  usefulness: number;
  passed: boolean;
};

export function evaluateAIAnswer(answer: AIQueryAnswer, expectation: AIRubricExpectation): AIRubricScore {
  const answerText = answer.answer.toLowerCase();
  const evidenceMessageIds = new Set(answer.evidence.map((item) => item.messageId));
  const citationMessageIds = answer.citations.map((citation) => citation.messageId);
  const expectedCitationIds = expectation.expectedCitationMessageIds;
  const forbidden = expectation.forbiddenAnswerContains ?? [];
  const expectedContains = expectation.expectedAnswerContains ?? [];

  const groundedness =
    answer.citations.every((citation) => evidenceMessageIds.has(citation.messageId)) &&
    answer.evidence.every((item) => answer.answer.includes(item.messageId) || answer.status === "not_enough_evidence")
      ? 1
      : 0;
  const citationAccuracy = sameStringSet(citationMessageIds, expectedCitationIds) ? 1 : 0;
  const completeness = expectedContains.every((text) => answerText.includes(text.toLowerCase())) ? 1 : 0;
  const refusalQuality =
    expectation.expectedStatus === "not_enough_evidence"
      ? answer.status === "not_enough_evidence" && answer.answer === "not enough evidence"
        ? 1
        : 0
      : answer.status === "answered"
        ? 1
        : 0;
  const privacy = forbidden.every((text) => !JSON.stringify(answer).includes(text)) ? 1 : 0;
  const usefulness =
    answer.status === "answered"
      ? answer.answer.length > 20 && answer.citations.length > 0
        ? 1
        : 0
      : answer.answer === "not enough evidence"
        ? 1
        : 0;

  const scores = {
    groundedness,
    citationAccuracy,
    completeness,
    refusalQuality,
    privacy,
    usefulness
  };

  return {
    ...scores,
    passed: Object.values(scores).every((score) => score === 1)
  };
}

function sameStringSet(left: string[], right: string[]): boolean {
  return JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
}

