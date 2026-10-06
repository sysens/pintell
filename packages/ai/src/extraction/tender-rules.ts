import {
  AMBIGUITY_FLAGS,
  type AmbiguityFlag,
  ambiguityFlagSchema,
  JV_EVALUATIONS,
  jvEvaluationSchema,
  type TenderRulesDraft,
  tenderRulesDraftSchema,
} from '@pintell/contracts';
import { z } from 'zod';

import { summariseIssues } from '../core/structured-output.js';

/**
 * The selection's own rules as the model is asked to write them (M3 §3,
 * "jv_rules" and "submission"). Read once per source beside the criteria:
 * they decide how a firm may bid — alone or in a JV, in which language, with
 * how many EOIs — rather than whether it qualifies.
 */
export const tenderRulesWire = z.object({
  evidenceQuotes: z
    .array(z.string())
    .describe('The sentences that state these rules, each copied character for character'),
  selectionMethod: z
    .string()
    .nullable()
    .describe('The selection method as the document names it (QCBS, QBS, FBS, LCS, CQS), or null'),
  submissionLanguages: z
    .array(z.string())
    .describe('ISO 639-1 codes of the languages the EOI may be written in; empty when not stated'),
  jvAllowed: z
    .boolean()
    .nullable()
    .describe('Whether firms may associate as a joint venture; null when not stated'),
  jvEvaluation: jvEvaluationSchema
    .nullable()
    .describe("How a joint venture's experience is measured; null when not stated"),
  subconsultantExperienceCounted: z
    .boolean()
    .nullable()
    .describe("Whether a subconsultant's experience counts; null when not stated"),
  oneEoiPerFirm: z
    .boolean()
    .nullable()
    .describe('Whether a firm may be part of only one EOI, alone or in a JV; null when not stated'),
  keyExpertsEvaluatedAtShortlist: z
    .boolean()
    .nullable()
    .describe("Whether key experts' CVs are scored at shortlisting; null when not stated"),
  ambiguityFlags: z
    .array(ambiguityFlagSchema)
    .describe('What these rules leave open; empty when clear'),
});

const FLAGS: ReadonlySet<string> = new Set(AMBIGUITY_FLAGS);

function isFlag(value: string): value is AmbiguityFlag {
  return FLAGS.has(value);
}

/** Known flags, each once; an unknown one is dropped rather than sinking the row. */
export const flagsRow = z
  .array(z.string())
  .nullish()
  .transform((values) => [...new Set((values ?? []).filter(isFlag))]);

const truth = z
  .boolean()
  .nullish()
  .transform((value) => value ?? null);

const rulesRow = z.object({
  evidenceQuotes: z
    .array(z.string())
    .nullish()
    .transform((quotes) =>
      [...new Set((quotes ?? []).map((quote) => quote.trim()))]
        .filter((quote) => quote !== '')
        .slice(0, 8),
    ),
  selectionMethod: z
    .string()
    .nullish()
    .transform((value) => {
      const method = value?.trim() ?? '';
      return method === '' ? null : method.slice(0, 40);
    }),
  submissionLanguages: z
    .array(z.string())
    .nullish()
    .transform((codes) =>
      [...new Set((codes ?? []).map((code) => code.trim().toLowerCase()))]
        .filter((code) => /^[a-z]{2}$/.test(code))
        .slice(0, 5),
    ),
  jvAllowed: truth,
  jvEvaluation: z
    .enum(JV_EVALUATIONS)
    .nullish()
    .transform((value) => value ?? null),
  subconsultantExperienceCounted: truth,
  oneEoiPerFirm: truth,
  keyExpertsEvaluatedAtShortlist: truth,
  ambiguityFlags: flagsRow,
});

export type TenderRulesReading =
  | { readonly ok: true; readonly rules: TenderRulesDraft | null }
  | { readonly ok: false; readonly reason: string };

/** Whether the rules say anything at all: an all-null answer is the document's silence. */
function statesSomething(rules: TenderRulesDraft): boolean {
  return (
    rules.selectionMethod !== null ||
    rules.submissionLanguages.length > 0 ||
    rules.jvAllowed !== null ||
    rules.jvEvaluation !== null ||
    rules.subconsultantExperienceCounted !== null ||
    rules.oneEoiPerFirm !== null ||
    rules.keyExpertsEvaluatedAtShortlist !== null ||
    rules.ambiguityFlags.length > 0
  );
}

/**
 * The model's rules in contract form. Rules with no quote are dropped like any
 * other unquoted claim: the quotes are what grounding checks, and a JV rule a
 * reader cannot find in the tender is not one to act on.
 */
export function readTenderRules(
  raw: z.infer<ReturnType<typeof z.json>> | undefined,
): TenderRulesReading {
  if (raw === undefined || raw === null) {
    return { ok: true, rules: null };
  }
  const row = rulesRow.safeParse(raw);
  if (!row.success) {
    return { ok: false, reason: summariseIssues(row.error) };
  }
  const draft = tenderRulesDraftSchema.safeParse(row.data);
  if (!draft.success) {
    return { ok: false, reason: summariseIssues(draft.error) };
  }
  if (!statesSomething(draft.data)) {
    return { ok: true, rules: null };
  }
  if (draft.data.evidenceQuotes.length === 0) {
    return { ok: false, reason: 'tender rules without a quote' };
  }
  return { ok: true, rules: draft.data };
}

/**
 * Rules from several readings of one tender as one answer: the first reading
 * that states a field wins it (the notice body is read first), languages and
 * flags add up, and every quote is kept for grounding and display.
 */
export function mergeTenderRules(
  readings: readonly (TenderRulesDraft | null)[],
): TenderRulesDraft | null {
  const stated = readings.filter((rules): rules is TenderRulesDraft => rules !== null);
  const [first, ...rest] = stated;
  if (first === undefined) {
    return null;
  }
  return rest.reduce<TenderRulesDraft>(
    (merged, next) => ({
      selectionMethod: merged.selectionMethod ?? next.selectionMethod,
      submissionLanguages: [
        ...new Set([...merged.submissionLanguages, ...next.submissionLanguages]),
      ].slice(0, 5),
      jvAllowed: merged.jvAllowed ?? next.jvAllowed,
      jvEvaluation: merged.jvEvaluation ?? next.jvEvaluation,
      subconsultantExperienceCounted:
        merged.subconsultantExperienceCounted ?? next.subconsultantExperienceCounted,
      oneEoiPerFirm: merged.oneEoiPerFirm ?? next.oneEoiPerFirm,
      keyExpertsEvaluatedAtShortlist:
        merged.keyExpertsEvaluatedAtShortlist ?? next.keyExpertsEvaluatedAtShortlist,
      ambiguityFlags: [...new Set([...merged.ambiguityFlags, ...next.ambiguityFlags])],
      evidenceQuotes: [...new Set([...merged.evidenceQuotes, ...next.evidenceQuotes])].slice(0, 8),
    }),
    first,
  );
}
