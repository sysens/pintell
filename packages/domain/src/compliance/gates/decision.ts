import type {
  DecisionCard,
  DecisionRadar,
  Gate,
  GateReason,
  Recommendation,
  RequirementTier,
  TenderRulesDraft,
  TierCounts,
  UnknownReason,
  Verdict,
} from '@pintell/contracts';

/** One counted criterion as the card reads it: its tier and how it came out. */
export interface CardCriterion {
  readonly id: string;
  readonly tier: RequirementTier | null;
  readonly isMandatory: boolean;
  readonly verdict: Verdict;
  readonly unknownReason: UnknownReason | null;
}

export interface DecisionInput {
  readonly gates: readonly Gate[];
  /** Counted criteria only: one awaiting review or not applicable decides nothing. */
  readonly criteria: readonly CardCriterion[];
  readonly tenderRules: TenderRulesDraft | null;
  /** The risk radar (see `decisionRadar`); null when it could not be read. */
  readonly radar?: DecisionRadar | null;
}

/** Open because of the tender's wording: the client answers these, not the profile. */
const ASK_THE_CLIENT: ReadonlySet<UnknownReason> = new Set([
  'ambiguous_criterion',
  'value_basis_unclear',
]);

const MAX_LISTED = 100;

/** Open gates only the client (or the bank's rules) can settle. */
const GATE_QUESTIONS: ReadonlySet<GateReason> = new Set(['country_not_listed', 'bank_unknown']);

type Bucket = Exclude<RequirementTier, 'strategic'>;

/** A criterion read before tiers existed counts as a minimum when mandatory, graded when not. */
function bucketOf(criterion: CardCriterion): Bucket | null {
  const tier = criterion.tier ?? (criterion.isMandatory ? 'minimum' : 'graded');
  return tier === 'strategic' ? null : tier;
}

function counts(criteria: readonly CardCriterion[]): TierCounts {
  const of = (verdict: Verdict) => criteria.filter((entry) => entry.verdict === verdict).length;
  return {
    satisfied: of('satisfied'),
    failed: of('failed'),
    unknown: of('unknown'),
    total: criteria.length,
  };
}

function asksTheClient(criterion: CardCriterion): boolean {
  return criterion.unknownReason !== null && ASK_THE_CLIENT.has(criterion.unknownReason);
}

/**
 * What to do, in the order the card's own example reasons (M3 §4): a closed
 * tender first; a failed gate keeps the firm out; a failed minimum is a JV's
 * job unless the tender forbids one; anything the profile can still answer
 * comes before what only the client can; and only then "submit". The JV rule
 * matters to a firm that needs a partner, so it never holds back one that
 * qualifies alone.
 */
function recommend(
  gates: readonly Gate[],
  deciding: readonly CardCriterion[],
  rules: TenderRulesDraft | null,
): Recommendation {
  if (gates.some((entry) => entry.kind === 'deadline' && entry.verdict === 'failed')) {
    return 'closed';
  }
  const gateFailed =
    gates.some((entry) => entry.verdict === 'failed') ||
    deciding.some((entry) => entry.verdict === 'failed' && bucketOf(entry) === 'gate');
  if (gateFailed) {
    return 'do_not_submit';
  }
  if (deciding.some((entry) => entry.verdict === 'failed')) {
    return rules?.jvAllowed === false ? 'do_not_submit' : 'consider_jv';
  }
  const openGates = gates.filter(
    (entry) =>
      entry.verdict === 'unknown' && entry.kind !== 'deadline' && entry.kind !== 'jv_rules',
  );
  // A country no list places, or a bank we hold no rules for, is a question for
  // the client: nothing the firm adds to its profile would answer it.
  const profileGates = openGates.filter((entry) => !GATE_QUESTIONS.has(entry.reason));
  const open = deciding.filter((entry) => entry.verdict === 'unknown');
  if (profileGates.length > 0 || open.some((entry) => !asksTheClient(entry))) {
    return 'complete_profile';
  }
  return open.length > 0 || openGates.length > 0 ? 'clarify' : 'submit';
}

/**
 * The radar's say in the advice. A high or medium signal is a question to put
 * to the buyer before bidding, never a finding of wrongdoing (docs/RADAR.md),
 * so it can turn "submit" into "ask first" and nothing stronger: it never
 * keeps a firm out, and the advice that already asks something of the firm
 * stands. A radar not read, pending or unsupported changes nothing — and the
 * card says the radar did not run rather than reading it as clean.
 */
function withRadar(
  advice: Recommendation,
  radar: DecisionRadar | null,
): { recommendation: Recommendation; radar: DecisionRadar | null } {
  if (radar?.state !== 'ready') {
    return { recommendation: advice, radar };
  }
  const holdsSubmit = advice === 'submit' && radar.signals.length > 0;
  return { recommendation: holdsSubmit ? 'clarify' : advice, radar: { ...radar, holdsSubmit } };
}

/**
 * The decision card of one firm against one tender (M3 §4): the gates, the
 * coverage of each tier, what keeps the firm out, which claims a document
 * would settle, which criteria to ask the client about, the radar's questions
 * for the buyer, and the advice.
 */
export function decisionCard(input: DecisionInput): DecisionCard {
  const by = (bucket: Bucket) => input.criteria.filter((entry) => bucketOf(entry) === bucket);
  const gateCriteria = by('gate');
  const minimum = by('minimum');
  const deciding = [...gateCriteria, ...minimum];
  const ids = (criteria: readonly CardCriterion[]) =>
    criteria.slice(0, MAX_LISTED).map((entry) => entry.id);
  const open = input.criteria.filter((entry) => entry.verdict === 'unknown');
  const advice = withRadar(
    recommend(input.gates, deciding, input.tenderRules),
    input.radar ?? null,
  );
  return {
    gates: [...input.gates],
    gateCriteria: counts(gateCriteria),
    minimum: counts(minimum),
    graded: counts(by('graded')),
    recommendation: advice.recommendation,
    gaps: ids(deciding.filter((entry) => entry.verdict === 'failed')),
    needsEvidence: ids(open.filter((entry) => entry.unknownReason === 'unverified_evidence')),
    needsClarification: ids(open.filter(asksTheClient)),
    tenderRules: input.tenderRules,
    radar: advice.radar,
  };
}
