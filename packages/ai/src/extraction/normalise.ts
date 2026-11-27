import {
  type EvaluationCriterionDraft,
  evaluationCriterionDraftSchema,
  type ExpertPositionDraft,
  expertPositionDraftSchema,
  CANONICAL_REQUIREMENT_KEYS,
  OTHER_KEY_PREFIX,
  REVIEW_CONFIDENCE_THRESHOLD,
  type RequiredDocumentDraft,
  requiredDocumentDraftSchema,
  type RequirementDraft,
  requirementDraftSchema,
  type TenderRulesDraft,
} from '@pintell/contracts';
import { z } from 'zod';

import { summariseIssues } from '../core/structured-output.js';
import { clamp, criterionRow, documentRow, expertRow, requirementRow } from './answer-rows.js';
import {
  type AnswerSection,
  type ExtractionAnswer,
  type ScopeSummary,
  scopeSummarySchema,
} from './output-schema.js';
import { readTenderRules } from './tender-rules.js';
import { settleValueBasis } from './value-basis.js';

/** The answer's outer shape. Rows stay raw JSON here so one bad row cannot sink the rest. */
export const extractionEnvelopeSchema = z.object({
  requirements: z.array(z.json()),
  expertPositions: z.array(z.json()),
  evaluationCriteria: z.array(z.json()),
  requiredDocuments: z.array(z.json()),
  scopeSummary: z.json().optional(),
  tenderRules: z.json().optional(),
  extractionConfidence: z.number(),
});
export type ExtractionEnvelope = z.infer<typeof extractionEnvelopeSchema>;

const NO_ROWS: Pick<
  ExtractionEnvelope,
  'requirements' | 'expertPositions' | 'evaluationCriteria' | 'requiredDocuments'
> = { requirements: [], expertPositions: [], evaluationCriteria: [], requiredDocuments: [] };
const rows = z.array(z.json());

/**
 * The outer shape of each answer, read into the full envelope with the lists
 * it was not asked for left empty. An answer must carry its own lists; what
 * another answer would carry is not read from it.
 */
const ENVELOPES: Readonly<Record<ExtractionAnswer, z.ZodType<ExtractionEnvelope>>> = {
  all: extractionEnvelopeSchema,
  requirements: z
    .object({ requirements: rows, extractionConfidence: z.number() })
    .transform((answer) => ({ ...NO_ROWS, ...answer })),
  positions: z
    .object({ expertPositions: rows, extractionConfidence: z.number() })
    .transform((answer) => ({ ...NO_ROWS, ...answer })),
  selection: z
    .object({
      evaluationCriteria: rows,
      requiredDocuments: rows,
      scopeSummary: z.json().optional(),
      tenderRules: z.json().optional(),
      extractionConfidence: z.number(),
    })
    .transform((answer) => ({ ...NO_ROWS, ...answer })),
};

export function answerEnvelopeSchema(answer: ExtractionAnswer): z.ZodType<ExtractionEnvelope> {
  return ENVELOPES[answer];
}

/** A row dropped at the boundary, kept as data so a prompt regression is visible. */
export interface RejectedRow {
  section: AnswerSection;
  index: number;
  reason: string;
}

export interface ExtractionOutput {
  requirements: RequirementDraft[];
  expertPositions: ExpertPositionDraft[];
  evaluationCriteria: EvaluationCriterionDraft[];
  requiredDocuments: RequiredDocumentDraft[];
  scopeSummary: ScopeSummary | null;
  /** The selection's rules (JV, one EOI, language), when the source states any. */
  tenderRules: TenderRulesDraft | null;
  /** The model's confidence in the whole answer, clamped to 0–1. */
  extractionConfidence: number;
  /** Below the review threshold (TZ §2.4): hold the run for an operator. */
  needsReview: boolean;
  rejected: RejectedRow[];
  /** Rows whose key an earlier layer already established; dropped and counted. */
  excludedKeysReturned: number;
  duplicatesDropped: number;
}

const CANONICAL_KEYS: ReadonlySet<string> = new Set(CANONICAL_REQUIREMENT_KEYS);

/**
 * A key the offered catalogue covers, or the row's own name namespaced as
 * `other:` (R9). The output format allows any string beside the enum, so a bare
 * `years_experience` — or a key operators have deactivated — is namespaced
 * here for review rather than dropped; the contracts schema then rejects
 * anything that still is not a valid key.
 */
export function namespaceKey(raw: string, offered: ReadonlySet<string> = CANONICAL_KEYS): string {
  const key = raw.trim().toLowerCase();
  if (offered.has(key)) {
    return key;
  }
  const name = key.startsWith(OTHER_KEY_PREFIX) ? key.slice(OTHER_KEY_PREFIX.length) : key;
  const slug = name
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+/, '')
    .replace(/_+$/, '')
    .slice(0, 57);
  return `${OTHER_KEY_PREFIX}${slug}`;
}

export interface NormaliseOptions {
  roleSlugs: readonly string[];
  excludeKeys: ReadonlySet<string>;
  /** Keys the call offered; the canonical list when omitted. */
  offeredKeys?: ReadonlySet<string>;
}

type RowResult<T> = { ok: true; value: T } | { ok: false; reason: string };

function parseRow<T>(raw: z.infer<ReturnType<typeof z.json>>, lenient: z.ZodType<T>): RowResult<T> {
  const parsed = lenient.safeParse(raw);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : { ok: false, reason: summariseIssues(parsed.error) };
}

function strict<T>(schema: z.ZodType<T>, candidate: object): RowResult<T> {
  const parsed = schema.safeParse(candidate);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : { ok: false, reason: summariseIssues(parsed.error) };
}

/**
 * Maps the envelope onto the contracts drafts, dropping what cannot be used:
 * a row with no quote (a model declining to claim — silence, not a
 * hallucination), a row that fails the contracts schemas, an excluded key, a
 * duplicate. Quotes are never checked against the source here; grounding is
 * the pipeline's exact canonical match, and an unfindable quote must reach it
 * so the hallucination rate stays measurable.
 */
export function normaliseEnvelope(
  envelope: ExtractionEnvelope,
  options: NormaliseOptions,
): ExtractionOutput {
  const rejected: RejectedRow[] = [];
  const reject = (section: AnswerSection, index: number, reason: string) => {
    rejected.push({ section, index, reason });
  };
  const seen = new Set<string>();
  let duplicatesDropped = 0;
  const isNew = (fingerprint: string) => {
    if (seen.has(fingerprint)) {
      duplicatesDropped += 1;
      return false;
    }
    seen.add(fingerprint);
    return true;
  };
  let excludedKeysReturned = 0;
  const roles = new Set(options.roleSlugs);

  const requirements: RequirementDraft[] = [];
  envelope.requirements.forEach((raw, index) => {
    const row = parseRow(raw, requirementRow);
    const draft = row.ok
      ? strict(requirementDraftSchema, {
          ...row.value,
          key: namespaceKey(row.value.key, options.offeredKeys),
        })
      : row;
    if (!draft.ok) {
      reject('requirements', index, draft.reason);
    } else if (options.excludeKeys.has(draft.value.key)) {
      excludedKeysReturned += 1;
    } else if (isNew(`r|${draft.value.key}|${draft.value.evidenceQuote.toLowerCase()}`)) {
      requirements.push({
        ...draft.value,
        ...settleValueBasis(draft.value.expression, draft.value.ambiguityFlags ?? []),
      });
    }
  });

  const expertPositions: ExpertPositionDraft[] = [];
  envelope.expertPositions.forEach((raw, index) => {
    const row = parseRow(raw, expertRow);
    const roleSlug =
      row.ok && row.value.roleSlug !== null && roles.has(row.value.roleSlug)
        ? row.value.roleSlug
        : null;
    const draft = row.ok ? strict(expertPositionDraftSchema, { ...row.value, roleSlug }) : row;
    if (!draft.ok) {
      reject('expertPositions', index, draft.reason);
    } else if (
      isNew(`e|${draft.value.title.toLowerCase()}|${draft.value.evidenceQuote.toLowerCase()}`)
    ) {
      expertPositions.push(draft.value);
    }
  });

  const evaluationCriteria: EvaluationCriterionDraft[] = [];
  envelope.evaluationCriteria.forEach((raw, index) => {
    const row = parseRow(raw, criterionRow);
    const draft = row.ok ? strict(evaluationCriterionDraftSchema, row.value) : row;
    if (!draft.ok) {
      reject('evaluationCriteria', index, draft.reason);
    } else if (
      isNew(`c|${draft.value.criterion.toLowerCase()}|${draft.value.evidenceQuote.toLowerCase()}`)
    ) {
      evaluationCriteria.push(draft.value);
    }
  });

  const requiredDocuments: RequiredDocumentDraft[] = [];
  envelope.requiredDocuments.forEach((raw, index) => {
    const row = parseRow(raw, documentRow);
    const draft = row.ok ? strict(requiredDocumentDraftSchema, row.value) : row;
    if (!draft.ok) {
      reject('requiredDocuments', index, draft.reason);
    } else if (isNew(`d|${draft.value.name.toLowerCase()}`)) {
      requiredDocuments.push(draft.value);
    }
  });

  const tenderRules = readTenderRules(envelope.tenderRules);
  if (!tenderRules.ok) {
    reject('tenderRules', 0, tenderRules.reason);
  }
  const extractionConfidence = clamp(envelope.extractionConfidence, 0, 1);
  return {
    requirements,
    expertPositions,
    evaluationCriteria,
    requiredDocuments,
    scopeSummary: summaryFrom(envelope.scopeSummary, reject),
    tenderRules: tenderRules.ok ? tenderRules.rules : null,
    extractionConfidence,
    needsReview: extractionConfidence < REVIEW_CONFIDENCE_THRESHOLD,
    rejected,
    excludedKeysReturned,
    duplicatesDropped,
  };
}

const summaryRow = scopeSummarySchema.extend({
  en: z.string().trim().min(1).max(4000),
  uz: z.string().trim().min(1).max(4000),
  ru: z.string().trim().min(1).max(4000),
});

function summaryFrom(
  raw: ExtractionEnvelope['scopeSummary'],
  reject: (section: AnswerSection, index: number, reason: string) => void,
): ScopeSummary | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const parsed = summaryRow.safeParse(raw);
  if (!parsed.success) {
    reject('scopeSummary', 0, summariseIssues(parsed.error));
    return null;
  }
  return parsed.data;
}
