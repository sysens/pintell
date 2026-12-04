import { jsonMessage, type MessageOptions } from '../../__fixtures__/claude.js';
import type { ClaudeMessage } from '../../core/claude-client.js';

type Row = Record<string, string | number | boolean | null | object>;

/** One requirement in the model's own wire shape. */
export function requirementRow(key: string, quote: string, overrides: Row = {}): Row {
  return {
    evidenceQuote: quote,
    key,
    label: 'Years of relevant experience',
    labelUz: 'Tegishli tajriba yillari',
    labelRu: 'Годы соответствующего опыта',
    expression: {
      kind: 'scalar',
      key: 'general_experience_years',
      op: '>=',
      value: 3,
      unit: 'years',
    },
    appliesTo: 'single',
    isMandatory: true,
    importance: 'medium',
    tier: 'minimum',
    ambiguityFlags: [],
    confidence: 0.9,
    ...overrides,
  };
}

/** A position's profile as the model writes it when the source states none of it. */
export const SILENT_PROFILE: Row = {
  code: '',
  staffGroup: '',
  isKeyExpert: 'not_stated',
  expertOrigin: 'not_stated',
  isTeamLeader: false,
  maxPoints: 0,
  education: '',
  generalExperienceYears: 0,
  specificExperienceYears: 0,
  specificExperience: '',
  similarAssignments: 0,
  similarAssignmentYears: 0,
  languageRequirements: '',
};

export function expertRow(
  title: string,
  roleSlug: string | null,
  quote: string,
  overrides: Row = {},
): Row {
  return {
    evidenceQuote: quote,
    title,
    roleSlug,
    count: 1,
    isMandatory: true,
    minimumQualifications: null,
    personMonths: null,
    personDays: 0,
    assessment: null,
    ...SILENT_PROFILE,
    ...overrides,
  };
}

export interface AnswerParts {
  requirements?: Row[];
  expertPositions?: Row[];
  evaluationCriteria?: Row[];
  requiredDocuments?: Row[];
  scopeSummary?: { en: string; uz: string; ru: string } | null;
  tenderRules?: Row | null;
  extractionConfidence?: number;
}

export function answerPayload(parts: AnswerParts = {}): object {
  return {
    requirements: parts.requirements ?? [],
    expertPositions: parts.expertPositions ?? [],
    evaluationCriteria: parts.evaluationCriteria ?? [],
    requiredDocuments: parts.requiredDocuments ?? [],
    ...(parts.scopeSummary === undefined ? {} : { scopeSummary: parts.scopeSummary }),
    tenderRules: parts.tenderRules ?? null,
    extractionConfidence: parts.extractionConfidence ?? 0.9,
  };
}

/** A complete model response carrying an extraction answer. */
export function answer(parts: AnswerParts = {}, options: MessageOptions = {}): ClaudeMessage {
  return jsonMessage(answerPayload(parts), {
    model: 'claude-haiku-4-5',
    input: 1400,
    output: 260,
    cacheRead: 1100,
    ...options,
  });
}

export const SUMMARY = {
  en: 'Design of the interior and exhibition of the Uzgen New Museum.',
  uz: "O'zgan yangi muzeyining interyer va ekspozitsiya dizayni.",
  ru: 'Дизайн интерьера и экспозиции нового музея Узгена.',
};
