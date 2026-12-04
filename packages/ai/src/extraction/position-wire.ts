import { EXPERT_ORIGINS, positionAssessmentSchema } from '@pintell/contracts';
import { z } from 'zod';

import { statedRule } from './tender-rules.js';

/** The verbatim warrant every extracted row carries. */
export const quote = z
  .string()
  .describe('The sentence that states it, copied character for character from the source.');

/**
 * What an RFP or its Terms of Reference states about one position (contracts
 * `positionProfileShape`). Silence is a value of the field's own type — an
 * empty string, zero, `not_stated` — never a null: the API allows 16
 * union-typed parameters per request and this schema already spends them, so
 * thirteen more nullable fields would be refused ("Schema is too complex").
 * `expertRow` turns each silence back into a null.
 */
const positionProfileWire = {
  code: z.string().describe('The position code as printed ("K-1", "KE4"); empty when it has none'),
  staffGroup: z
    .string()
    .describe(
      'The list the position sits in when the document splits its team ("Design", "Supervision"); empty when there is one list',
    ),
  isKeyExpert: statedRule(
    'Whether the document lists the position among its key experts (no: non-key or support staff)',
  ),
  expertOrigin: z
    .enum([...EXPERT_ORIGINS, 'not_stated'])
    .describe('international or national, only where the document says so; otherwise not_stated'),
  isTeamLeader: z.boolean().describe('true only for the position that leads the team'),
  maxPoints: z
    .number()
    .describe('The points the evaluation gives this position; 0 when it states none'),
  education: z.string().describe('The minimum education, as written; empty when not stated'),
  generalExperienceYears: z
    .number()
    .int()
    .describe('Minimum years of general professional experience; 0 when not stated'),
  specificExperienceYears: z
    .number()
    .int()
    .describe(
      "Minimum years in the position's own specialty or in similar positions; 0 when not stated",
    ),
  specificExperience: z
    .string()
    .describe('What the specific experience must be in, as written; empty when not stated'),
  similarAssignments: z
    .number()
    .int()
    .describe('The fewest similar assignments or projects required; 0 when not stated'),
  similarAssignmentYears: z
    .number()
    .describe('The shortest each of those must have lasted, in years; 0 when not stated'),
  languageRequirements: z
    .string()
    .describe('Languages and regional experience required, as written; empty when not stated'),
};

export function expertWire(roleSlugs: readonly string[]) {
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
    personDays: z
      .number()
      .describe(
        'The stated input in working days, where the document gives days and not months; 0 otherwise',
      ),
    assessment: positionAssessmentSchema
      .nullable()
      .describe('scored when the CV earns points, pass_fail when it only has to meet its minimum'),
    ...positionProfileWire,
  });
}
