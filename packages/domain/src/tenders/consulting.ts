import type { ConsultingAudience, TenderCategory } from '@pintell/contracts';

/**
 * Who a consulting notice is addressed to: a firm, or one named person.
 *
 * A second axis, not a finer sub-direction: the sub-direction says what the work
 * is, this says who may answer. Folding them together would make "individual IT
 * advisory" unaskable without a sub-direction per audience.
 *
 * The answer is read, not guessed. Upstream ships the selection method with its
 * own name, and one of them is `Individual Consultant Selection`; the name is
 * matched rather than the `INDV` code, so a differently coded individual
 * selection is still recognised.
 */

/** Why an audience was (or was not) decided — a code the console can translate. */
export type AudienceBasis =
  'method_name' | 'method_code' | 'ambiguous_method' | 'no_signal' | 'not_consulting';

export interface AudienceGuess {
  /** Null = not determined, which is never offered as a filter value. */
  readonly audience: ConsultingAudience | null;
  readonly basis: AudienceBasis;
  /** The method name or code the decision rests on, quotable back to a reader. */
  readonly evidence: string | null;
}

export interface AudienceInput {
  readonly category: TenderCategory;
  readonly procurementMethodCode?: string | null;
  readonly procurementMethodName?: string | null;
}

const INDIVIDUAL_MARKER = 'individual';

/**
 * NEEDS_VERIFICATION (legacy open question Q18). These are the remaining
 * consultant-selection codes in the mirror. Reading them as "selects a firm" is
 * an inference from their names — no sentence in the data, and nothing sourced
 * from the Procurement Regulations, says so. It ships as a reviewable list
 * because a wrong entry mislabels a filter and can never reach a compliance
 * verdict. Measured result on the legacy mirror: 4,827 firm, 4,793 individual,
 * 2,002 consulting notices left unanswered.
 */
export const FIRM_SELECTION_METHODS: ReadonlySet<string> = new Set([
  'CQS', // Consultant Qualification Selection
  'QCBS', // Quality and Cost-Based Selection
  'QBS', // Quality Based Selection
  'LCS', // Least Cost Selection
  'FBS', // Fixed Budget Selection
]);

/**
 * In neither set on purpose. Direct Selection (`CDS`/`DIR`) is open to both
 * audiences, and `UN`/`NPO` engage an organisation that is not a vendor in this
 * product's sense. An empty value is answerable later; a guessed one is not.
 */
export const AMBIGUOUS_SELECTION_METHODS: ReadonlySet<string> = new Set([
  'CDS',
  'DIR',
  'UN',
  'NPO',
]);

/**
 * Decides whether a consulting notice is for firms or individuals. Every other
 * direction gets no audience: goods and works are procured from firms by
 * definition, and a populated column there would invite a filter that excludes
 * nothing.
 */
export function classifyAudience(input: AudienceInput): AudienceGuess {
  if (input.category !== 'consulting') {
    return { audience: null, basis: 'not_consulting', evidence: null };
  }
  const name = (input.procurementMethodName ?? '').trim();
  const methodCode = (input.procurementMethodCode ?? '').trim().toUpperCase();

  if (name.toLowerCase().includes(INDIVIDUAL_MARKER)) {
    return { audience: 'individual', basis: 'method_name', evidence: name };
  }
  if (FIRM_SELECTION_METHODS.has(methodCode)) {
    return { audience: 'firm', basis: 'method_code', evidence: methodCode };
  }
  if (AMBIGUOUS_SELECTION_METHODS.has(methodCode)) {
    return { audience: null, basis: 'ambiguous_method', evidence: methodCode };
  }
  return { audience: null, basis: 'no_signal', evidence: null };
}
