import {
  ambiguityFlagSchema,
  appliesToSchema,
  CANONICAL_REQUIREMENT_KEYS,
  evaluationPartSchema,
  importanceSchema,
  requirementTierSchema,
} from '@pintell/contracts';
import { z } from 'zod';

import { type StructuredSchema, toStructuredSchema } from '../core/structured-schema.js';
import { expressionWireSchema } from './expression-wire.js';
import { expertWire, quote } from './position-wire.js';
import { tenderRulesWire } from './tender-rules.js';

/**
 * The key field: the catalogue's keys as an enum, beside a free string for the
 * `other:` escape (normalised afterwards). An empty catalogue offers only the escape.
 */
function keyWire(keys: readonly string[]) {
  const escape = z.string().describe('other:<snake_case>, only when no offered key fits');
  const [first, ...rest] = keys;
  return first === undefined ? escape : z.union([z.enum([first, ...rest]), escape]);
}

function requirementWire(keys: readonly string[]) {
  return z.object({
    evidenceQuote: quote,
    key: keyWire(keys),
    label: z.string().describe('English name of the criterion: a short phrase'),
    labelUz: z.string().describe('The same name in Uzbek (Latin script), written natively'),
    labelRu: z.string().describe('The same name in Russian, written natively'),
    expression: expressionWireSchema,
    appliesTo: appliesToSchema,
    isMandatory: z.boolean(),
    importance: importanceSchema,
    tier: requirementTierSchema.describe(
      'gate excludes a bidder who misses it; minimum is a pass/fail shortlisting threshold; graded earns points; strategic constrains how to bid',
    ),
    ambiguityFlags: z
      .array(ambiguityFlagSchema)
      .describe('What the wording leaves open; empty when the criterion is clear'),
    confidence: z.number().describe('0 to 1: how sure you are of this reading'),
  });
}

const evaluationCriterionWire = z.object({
  evidenceQuote: quote,
  criterion: z.string().describe('The criterion as the document names it'),
  weightPercent: z.number().nullable().describe('Share of the total score in percent, or null'),
  part: evaluationPartSchema
    .nullable()
    .describe('firm_experience (Part A), personnel (Part B), approach, or other'),
  maxPoints: z.number().nullable().describe('The most points the criterion can score, or null'),
  passThreshold: z
    .number()
    .nullable()
    .describe('Points this criterion alone must reach, only when the document sets one, or null'),
  evidenceRequired: z
    .string()
    .nullable()
    .describe('What the bidder must submit to prove it, as written, or null'),
});

const requiredDocumentWire = z.object({
  evidenceQuote: quote,
  name: z.string().describe('The document to submit, as a short phrase'),
});

export const scopeSummarySchema = z.object({
  en: z.string().describe('200 to 300 words in English'),
  uz: z.string().describe('The same summary in Uzbek (Latin script)'),
  ru: z.string().describe('The same summary in Russian'),
});
export type ScopeSummary = z.infer<typeof scopeSummarySchema>;

/** Everything an answer can carry beside its confidence, in the order `all` writes it. */
export const ANSWER_SECTIONS = [
  'requirements',
  'expertPositions',
  'evaluationCriteria',
  'requiredDocuments',
  'tenderRules',
  'scopeSummary',
] as const;
export type AnswerSection = (typeof ANSWER_SECTIONS)[number];

/**
 * What one request asks for. `all`: everything Module 1 names, in one answer.
 * The other three are that answer in parts: `requirements`; `positions`, the
 * expert positions alone, which is also all an expert search needs of a
 * tender document; and `selection`, how submissions are scored, what must be
 * submitted, the selection's own rules and the scope summary.
 *
 * The parts exist because the API compiles the schema into a grammar and
 * refuses one it finds too large ("The compiled grammar is too large").
 * Measured against the live API on 2026-11-14 and again on 2026-11-20
 * (`grammarWeight`): the API accepts a weight of 72 and `all` weighs twice
 * that, with or without the summary or the position profile, while the
 * requirement tree alone is most of what one request can carry. No list can
 * be dropped to make room, so a reading that wants everything sends
 * `ANSWER_PARTS`. Where the schema is not compiled (a model gateway carries
 * it as an instruction) `all` is still one request.
 */
export const EXTRACTION_ANSWERS = ['all', 'requirements', 'positions', 'selection'] as const;
export type ExtractionAnswer = (typeof EXTRACTION_ANSWERS)[number];

/** The requests that together carry `all`. */
export const ANSWER_PARTS = [
  'requirements',
  'positions',
  'selection',
] as const satisfies readonly ExtractionAnswer[];

/** The sections each answer carries; the summary only where the call wants one. */
export const ANSWER_CONTENTS: Readonly<Record<ExtractionAnswer, readonly AnswerSection[]>> = {
  all: ANSWER_SECTIONS,
  requirements: ['requirements'],
  positions: ['expertPositions'],
  selection: ['evaluationCriteria', 'requiredDocuments', 'tenderRules', 'scopeSummary'],
};

export function answerCarries(answer: ExtractionAnswer, section: AnswerSection): boolean {
  return ANSWER_CONTENTS[answer].includes(section);
}

export interface OutputSchemaOptions {
  roleSlugs: readonly string[];
  withScopeSummary: boolean;
  /** The catalogue's keys, offered as the `key` enum; the canonical list when omitted. */
  keys?: readonly string[];
  /** Defaults to `all`. */
  answer?: ExtractionAnswer;
}

/** The answer as the model is asked to write it: its sections, then how reliable the reading is. */
export function extractionWireSchema(options: OutputSchemaOptions) {
  const wires: Record<Exclude<AnswerSection, 'scopeSummary'>, () => z.ZodType> = {
    requirements: () => z.array(requirementWire(options.keys ?? CANONICAL_REQUIREMENT_KEYS)),
    expertPositions: () => z.array(expertWire(options.roleSlugs)),
    evaluationCriteria: () => z.array(evaluationCriterionWire),
    requiredDocuments: () => z.array(requiredDocumentWire),
    tenderRules: () => tenderRulesWire.nullable(),
  };
  const answer = options.answer ?? 'all';
  const fields: Record<string, z.ZodType> = {};
  for (const section of ANSWER_CONTENTS[answer]) {
    if (section !== 'scopeSummary') {
      fields[section] = wires[section]();
    }
  }
  fields.extractionConfidence = z
    .number()
    .describe('0 to 1: how complete and reliable this answer is');
  if (options.withScopeSummary && answerCarries(answer, 'scopeSummary')) {
    fields.scopeSummary = scopeSummarySchema.nullable();
  }
  return z.object(fields);
}

/** Distinct schemas kept: a new taxonomy or vocabulary adds a few, a long-lived worker sees few. */
const MAX_CACHED_SCHEMAS = 32;
const schemaCache = new Map<string, StructuredSchema>();

/**
 * The JSON schema sent as `output_config.format`. The role list and the key
 * catalogue vary with the taxonomy and the vocabulary, not per notice, so the
 * schema — which the API compiles and caches for a day — stays byte-identical
 * across calls; excluded keys are deliberately not removed from the key enum
 * for the same reason. Only what an answer carries is part of its identity: a
 * new role does not make the requirements schema a new one. Memoised because
 * deriving it walks the whole grammar.
 */
export function extractionOutputFormat(options: OutputSchemaOptions): StructuredSchema {
  const answer = options.answer ?? 'all';
  const cacheKey = JSON.stringify([
    answer,
    answerCarries(answer, 'expertPositions') ? options.roleSlugs : null,
    answerCarries(answer, 'scopeSummary') && options.withScopeSummary,
    answerCarries(answer, 'requirements') ? (options.keys ?? CANONICAL_REQUIREMENT_KEYS) : null,
  ]);
  const cached = schemaCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }
  const schema = toStructuredSchema(extractionWireSchema(options));
  if (schemaCache.size >= MAX_CACHED_SCHEMAS) {
    schemaCache.clear();
  }
  schemaCache.set(cacheKey, schema);
  return schema;
}
