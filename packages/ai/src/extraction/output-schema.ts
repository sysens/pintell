import {
  ambiguityFlagSchema,
  appliesToSchema,
  CANONICAL_REQUIREMENT_KEYS,
  countNodeSchema,
  DERIVED_RECORD_FIELDS,
  evaluationPartSchema,
  existsNodeSchema,
  importanceSchema,
  positionAssessmentSchema,
  PROFILE_COLLECTIONS,
  PROFILE_SCALAR_FIELDS,
  recordFilterSchema,
  requirementTierSchema,
  scalarNodeSchema,
} from '@pintell/contracts';
import { z } from 'zod';

import { type StructuredSchema, toStructuredSchema } from '../core/structured-schema.js';
import { tenderRulesWire } from './tender-rules.js';

/**
 * A name from a closed list, beside a free string for what the list does not
 * cover. The list steers the model to the profile's own names; the escape keeps
 * a criterion no profile field holds expressible, and the pipeline flags it
 * (`offVocabularyNames`) rather than forcing it onto a field that means
 * something else.
 */
function vocabularyWire(names: readonly string[], escape: string) {
  const free = z.string().min(1).max(64).describe(escape);
  const [first, ...rest] = [...new Set(names)];
  return first === undefined ? free : z.union([z.enum([first, ...rest]), free]);
}

/**
 * The profile's vocabulary as the model is offered it, read from the contracts'
 * lists so a profile field added there is offered here without a second edit.
 */
const scalarKeyWire = vocabularyWire(
  PROFILE_SCALAR_FIELDS.map((field) => field.key),
  "the requirement's own key, only when no declared value above fits",
);
const entityWire = vocabularyWire(
  PROFILE_COLLECTIONS.map((collection) => collection.entity),
  'a record kind in snake_case, only when no collection above fits',
);
const fieldWire = vocabularyWire(
  PROFILE_COLLECTIONS.flatMap((collection) => [
    ...collection.fields.map((field) => field.key),
    ...(DERIVED_RECORD_FIELDS[collection.entity] ?? []).map((field) => field.key),
  ]),
  'a field name in snake_case, only when no field above fits',
);
const filterWire = recordFilterSchema.extend({ field: fieldWire });
const whereWire = z.array(filterWire).max(10).optional();
const scalarWire = scalarNodeSchema.extend({ key: scalarKeyWire });
const countWire = countNodeSchema.extend({ entity: entityWire, where: whereWire });
const existsWire = existsNodeSchema.extend({ entity: entityWire, where: whereWire });

/**
 * The shape the model is asked to write. Built from the contracts grammar's own
 * leaf schemas, so the model can only be invited to write trees the engine
 * parses — the legacy schema said `type`/`field` while the engine read
 * `kind`/`key`, and every extraction would have been discarded.
 *
 * Structured outputs reject recursive schemas, so the recursive grammar is
 * unrolled to the depth the prompt allows: a combinator's children are leaves.
 */
const leafNode = z.discriminatedUnion('kind', [scalarWire, countWire, existsWire]);
const nodeLabel = z.string().max(300).optional();

export const expressionWireSchema = z.discriminatedUnion('kind', [
  scalarWire,
  countWire,
  existsWire,
  z.object({
    kind: z.literal('all'),
    children: z.array(leafNode).min(1).max(20),
    label: nodeLabel,
  }),
  z.object({
    kind: z.literal('any'),
    children: z.array(leafNode).min(1).max(20),
    label: nodeLabel,
  }),
  z.object({ kind: z.literal('not'), child: leafNode, label: nodeLabel }),
]);

const quote = z
  .string()
  .describe('The sentence that states it, copied character for character from the source.');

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

function expertWire(roleSlugs: readonly string[]) {
  const [first, ...rest] = roleSlugs;
  const roleSlug =
    first === undefined
      ? z.null().describe('No role taxonomy is available; always null')
      : z
          .enum([first, ...rest])
          .nullable()
          .describe('The closest role, or null when none fits');
  return z.object({
    evidenceQuote: quote,
    title: z.string().describe('The position exactly as the document names it'),
    roleSlug,
    count: z.number().int().describe('How many people; 1 unless a number is stated'),
    isMandatory: z.boolean(),
    minimumQualifications: z
      .string()
      .nullable()
      .describe('The minimum education and experience the position requires, as written, or null'),
    personMonths: z.number().nullable().describe('The stated input in person-months, or null'),
    assessment: positionAssessmentSchema
      .nullable()
      .describe('scored when the CV earns points, pass_fail when it only has to meet its minimum'),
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

export interface OutputSchemaOptions {
  roleSlugs: readonly string[];
  withScopeSummary: boolean;
  /** The catalogue's keys, offered as the `key` enum; the canonical list when omitted. */
  keys?: readonly string[];
}

export function extractionWireSchema(options: OutputSchemaOptions) {
  const fields = {
    requirements: z.array(requirementWire(options.keys ?? CANONICAL_REQUIREMENT_KEYS)),
    expertPositions: z.array(expertWire(options.roleSlugs)),
    evaluationCriteria: z.array(evaluationCriterionWire),
    requiredDocuments: z.array(requiredDocumentWire),
    tenderRules: tenderRulesWire.nullable(),
    extractionConfidence: z.number().describe('0 to 1: how complete and reliable this answer is'),
  };
  return options.withScopeSummary
    ? z.object({ ...fields, scopeSummary: scopeSummarySchema.nullable() })
    : z.object(fields);
}

/** Distinct schemas kept: a new taxonomy or vocabulary adds one, a long-lived worker sees few. */
const MAX_CACHED_SCHEMAS = 16;
const schemaCache = new Map<string, StructuredSchema>();

/**
 * The JSON schema sent as `output_config.format`. The role list and the key
 * catalogue vary with the taxonomy and the vocabulary, not per notice, so the
 * schema — which the API compiles and caches for a day — stays byte-identical
 * across calls; excluded keys are deliberately not removed from the key enum
 * for the same reason. Memoised because deriving it walks the whole grammar.
 */
export function extractionOutputFormat(options: OutputSchemaOptions): StructuredSchema {
  const cacheKey = JSON.stringify([
    options.roleSlugs,
    options.withScopeSummary,
    options.keys ?? CANONICAL_REQUIREMENT_KEYS,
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
