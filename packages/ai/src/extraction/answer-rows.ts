import {
  appliesToSchema,
  EVALUATION_PARTS,
  importanceSchema,
  POSITION_ASSESSMENTS,
  REQUIREMENT_TIERS,
} from '@pintell/contracts';
import { z } from 'zod';

import { flagsRow } from './tender-rules.js';

export const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));
const phrase = z
  .string()
  .trim()
  .transform((value) => value.slice(0, 300));
const quote = z.string().trim();

// The model's rows in lenient form: trimmed, clamped, then re-validated by the
// contracts schemas. Enums are not repaired — the output format enforces them,
// so a value outside one means something upstream is broken, and the row goes.
export const requirementRow = z.object({
  evidenceQuote: quote,
  key: z.string().trim(),
  label: phrase,
  labelUz: phrase,
  labelRu: phrase,
  expression: z.json(),
  appliesTo: appliesToSchema,
  isMandatory: z.boolean(),
  importance: importanceSchema,
  // Optional in the contract: a row without a tier is still a criterion.
  tier: z
    .enum(REQUIREMENT_TIERS)
    .nullish()
    .transform((value) => value ?? undefined),
  ambiguityFlags: flagsRow,
  confidence: z.number().transform((value) => clamp(value, 0, 1)),
});

/** A non-negative figure the model may omit; anything else is no answer rather than a wrong one. */
const figure = z
  .number()
  .nullish()
  .transform((value) => (value === undefined || value === null || value < 0 ? null : value));

/** Free text the model may omit, trimmed and bounded; blank is no answer. */
function note(max: number) {
  return z
    .string()
    .nullish()
    .transform((value) => {
      const text = value?.trim() ?? '';
      return text === '' ? null : text.slice(0, max);
    });
}

/** One of `values`, or null when the model left it out. */
function choice<const Values extends readonly [string, ...string[]]>(values: Values) {
  return z
    .enum(values)
    .nullish()
    .transform((value) => value ?? null);
}

export const expertRow = z.object({
  evidenceQuote: quote,
  title: phrase,
  roleSlug: z.string().nullable(),
  count: z.number().transform((value) => clamp(Math.round(value), 1, 100)),
  isMandatory: z.boolean(),
  minimumQualifications: note(4000),
  personMonths: figure.transform((value) => (value === null || value > 1000 ? null : value)),
  assessment: choice(POSITION_ASSESSMENTS),
});

export const criterionRow = z.object({
  evidenceQuote: quote,
  criterion: z
    .string()
    .trim()
    .transform((value) => value.slice(0, 500)),
  weightPercent: z
    .number()
    .nullable()
    .transform((value) => (value === null || value < 0 || value > 100 ? null : value)),
  part: choice(EVALUATION_PARTS),
  maxPoints: figure,
  passThreshold: figure,
  evidenceRequired: note(2000),
});

export const documentRow = z.object({ evidenceQuote: quote, name: phrase });
