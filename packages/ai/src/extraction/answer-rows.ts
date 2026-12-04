import {
  appliesToSchema,
  EVALUATION_PARTS,
  EXPERT_ORIGINS,
  importanceSchema,
  POSITION_ASSESSMENTS,
  REQUIREMENT_TIERS,
} from '@pintell/contracts';
import { z } from 'zod';

import { flagsRow, truth } from './tender-rules.js';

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

/**
 * A figure whose zero means "not stated" (the wire has no null for it): a
 * positive number up to `max`, or no answer. Out of range is no answer rather
 * than a clamped one — "250 years" is a misreading, not sixty.
 */
function positive(max: number, whole = false) {
  return z
    .number()
    .nullish()
    .transform((value) => {
      const figure = whole && typeof value === 'number' ? Math.round(value) : value;
      return typeof figure !== 'number' || !(figure > 0) || figure > max ? null : figure;
    });
}

const expertOrigin = z
  .enum([...EXPERT_ORIGINS, 'not_stated'])
  .nullish()
  .transform((value) => (value === 'not_stated' ? null : (value ?? null)));

const statedYears = z.looseObject({
  generalExperienceYears: z.number().nullish(),
  specificExperienceYears: z.number().nullish(),
});

/**
 * One figure with no split is general experience (the prompt's rule, and how
 * the hand-checked readings file it). Readings of one text disagreed on a lone
 * figure that names a field ("not less than 5 years of public consultations"),
 * so a row that gives only the specific figure has it moved here, where every
 * reading agrees. A general figure the model gave out of range still counts as
 * given: the specific one then stays.
 */
function loneFigureIsGeneral<Raw>(raw: Raw): Raw | z.infer<typeof statedYears> {
  const row = statedYears.safeParse(raw);
  if (!row.success) {
    return raw;
  }
  const { generalExperienceYears: general, specificExperienceYears: specific } = row.data;
  const silent = general === undefined || general === null || general === 0;
  return silent && typeof specific === 'number' && specific > 0
    ? { ...row.data, generalExperienceYears: specific, specificExperienceYears: 0 }
    : raw;
}

const expertRowShape = z.object({
  evidenceQuote: quote,
  title: phrase,
  roleSlug: z.string().nullable(),
  count: z.number().transform((value) => clamp(Math.round(value), 1, 100)),
  isMandatory: z.boolean(),
  minimumQualifications: note(4000),
  personMonths: figure.transform((value) => (value === null || value > 1000 ? null : value)),
  personDays: positive(20_000),
  assessment: choice(POSITION_ASSESSMENTS),
  // The profile (output-schema.ts `positionProfileWire`); absent from answers written before it.
  // A table's row number ("1", "2") or a section number ("11.3") is no position code.
  code: note(32).transform((value) =>
    value !== null && /^\d+(?:\.\d+)*\.?$/u.test(value) ? null : value,
  ),
  staffGroup: note(200),
  isKeyExpert: truth,
  expertOrigin,
  isTeamLeader: z
    .boolean()
    .nullish()
    .transform((value) => value ?? false),
  maxPoints: positive(1000),
  education: note(1000),
  generalExperienceYears: positive(60, true),
  specificExperienceYears: positive(60, true),
  specificExperience: note(2000),
  similarAssignments: positive(100, true),
  similarAssignmentYears: positive(60),
  languageRequirements: note(1000),
});

/**
 * Working days a month, where a document gives a position's input in days
 * ("40 рабочих дней") and the product counts person-months: the World Bank's
 * usual 22. shortcut: a document that sets its own month (20 or 21 days) is
 * read at 22 too; carry the days themselves if that difference starts to matter.
 */
const WORKING_DAYS_A_MONTH = 22;

export const expertRow = z
  .preprocess(loneFigureIsGeneral, expertRowShape)
  .transform(({ personDays, ...row }) => ({
    ...row,
    personMonths:
      row.personMonths ??
      (personDays === null ? null : Math.round((10 * personDays) / WORKING_DAYS_A_MONTH) / 10),
  }));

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
