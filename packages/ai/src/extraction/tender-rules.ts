import {
  AMBIGUITY_FLAGS,
  type AmbiguityFlag,
  ambiguityFlagSchema,
  JV_EVALUATIONS,
  type TenderRulesDraft,
  tenderRulesDraftSchema,
} from '@pintell/contracts';
import { z } from 'zod';

import { summariseIssues } from '../core/structured-output.js';

/** A yes-or-no rule as the model writes it: silence has its own word, not a null. */
const STATED = ['yes', 'no', 'not_stated'] as const;
type Stated = (typeof STATED)[number];

const JV_EVALUATION_ANSWERS = [...JV_EVALUATIONS, 'not_stated'] as const;

export const statedRule = (description: string) =>
  z.enum(STATED).describe(`${description}; not_stated when the text does not say`);

/**
 * The selection's own rules as the model is asked to write them (M3 §3,
 * "jv_rules" and "submission"). Read once per source beside the criteria:
 * they decide how a firm may bid — alone or in a JV, in which language, with
 * how many EOIs — rather than whether it qualifies. The yes-or-no rules are
 * enums rather than nullable booleans: every nullable field is one more union
 * the structured-output grammar has to compile.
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
  jvAllowed: statedRule('Whether firms may associate as a joint venture'),
  jvEvaluation: z
    .enum(JV_EVALUATION_ANSWERS)
    .describe(
      "How a joint venture's experience is measured; not_stated when the text does not say",
    ),
  subconsultantExperienceCounted: statedRule("Whether a subconsultant's experience counts"),
  oneEoiPerFirm: statedRule('Whether a firm may be part of only one EOI, alone or in a JV'),
  keyExpertsEvaluatedAtShortlist: statedRule("Whether key experts' CVs are scored at shortlisting"),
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

const TRUTH: Readonly<Record<Stated, boolean | null>> = { yes: true, no: false, not_stated: null };

/** The wire's yes/no/not_stated, or a boolean or null as answers before the enum wrote them. */
export const truth = z
  .union([z.enum(STATED), z.boolean()])
  .nullish()
  .transform((value) => (typeof value === 'string' ? TRUTH[value] : (value ?? null)));

/** At most this many quotes per reading and per merged answer, as the contract allows. */
const MAX_QUOTES = 16;

const rulesRow = z.object({
  evidenceQuotes: z
    .array(z.string())
    .nullish()
    .transform((quotes) =>
      [...new Set((quotes ?? []).map((quote) => quote.trim()))]
        .filter((quote) => quote !== '')
        .slice(0, MAX_QUOTES),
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
    .enum(JV_EVALUATION_ANSWERS)
    .nullish()
    .transform((value) =>
      value === undefined || value === null || value === 'not_stated' ? null : value,
    ),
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

/** What the readings that state one field say: their one value, or a disagreement. */
interface Settled<T> {
  readonly value: T | null;
  readonly conflict: boolean;
}

function settle<T extends string | boolean>(
  values: readonly (T | null)[],
  sameAs: (value: T) => string = (value) => String(value),
): Settled<T> {
  const stated = values.filter((value): value is T => value !== null);
  const [first] = stated;
  if (first === undefined) {
    return { value: null, conflict: false };
  }
  return stated.every((value) => sameAs(value) === sameAs(first))
    ? { value: first, conflict: false }
    : { value: null, conflict: true };
}

/**
 * Rules from several readings of one tender as one answer — the chunks of a
 * document, the sources of a pass, a pass over the one before it. A field the
 * readings that state it agree on keeps that value (the first spelling, the
 * notice body being read first); one they state differently is left unknown
 * and flagged versions_conflict, because picking either side could tell a
 * firm it may bid as a JV the tender forbids. Languages, flags and quotes add
 * up, every quote kept for grounding and display.
 */
export function mergeTenderRules(
  readings: readonly (TenderRulesDraft | null)[],
): TenderRulesDraft | null {
  const stated = readings.filter((rules): rules is TenderRulesDraft => rules !== null);
  if (stated.length === 0) {
    return null;
  }
  const selectionMethod = settle(
    stated.map((rules) => rules.selectionMethod),
    (method) => method.toLowerCase(),
  );
  const jvAllowed = settle(stated.map((rules) => rules.jvAllowed));
  const jvEvaluation = settle(stated.map((rules) => rules.jvEvaluation));
  const subconsultantExperienceCounted = settle(
    stated.map((rules) => rules.subconsultantExperienceCounted),
  );
  const oneEoiPerFirm = settle(stated.map((rules) => rules.oneEoiPerFirm));
  const keyExpertsEvaluatedAtShortlist = settle(
    stated.map((rules) => rules.keyExpertsEvaluatedAtShortlist),
  );
  const conflict = [
    selectionMethod,
    jvAllowed,
    jvEvaluation,
    subconsultantExperienceCounted,
    oneEoiPerFirm,
    keyExpertsEvaluatedAtShortlist,
  ].some((field) => field.conflict);
  const flags: AmbiguityFlag[] = stated.flatMap((rules) => rules.ambiguityFlags);
  if (conflict) {
    flags.push('versions_conflict');
  }
  return {
    selectionMethod: selectionMethod.value,
    submissionLanguages: [...new Set(stated.flatMap((rules) => rules.submissionLanguages))].slice(
      0,
      5,
    ),
    jvAllowed: jvAllowed.value,
    jvEvaluation: jvEvaluation.value,
    subconsultantExperienceCounted: subconsultantExperienceCounted.value,
    oneEoiPerFirm: oneEoiPerFirm.value,
    keyExpertsEvaluatedAtShortlist: keyExpertsEvaluatedAtShortlist.value,
    ambiguityFlags: [...new Set(flags)],
    evidenceQuotes: [...new Set(stated.flatMap((rules) => rules.evidenceQuotes))].slice(
      0,
      MAX_QUOTES,
    ),
  };
}
