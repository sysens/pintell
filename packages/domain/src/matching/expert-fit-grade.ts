import {
  type MatchFactor,
  type MatchFactorResult,
  type MatchOutcome,
  MAX_SCORE_WITH_GAP,
} from '@pintell/contracts';

/**
 * What one assessed requirement is worth and what a set of them adds up to:
 * the score, the coverage and the rank of an expert's fit to a position.
 */

export interface ExpertFit {
  /** 0 to 100: the share of what could be checked that the profile meets. */
  readonly score: number;
  /** 0 to 1: how much of what the position asks the profile says anything about. */
  readonly coverage: number;
  readonly factors: readonly MatchFactorResult[];
  /**
   * What the fits of one position are ranked by, -1 to 1: what is shown met
   * less what is shown missed, as a share of everything asked. What is
   * unknown counts for nothing either way.
   */
  readonly evidence: number;
  /** Years the profile shows in the position's specialty, asked for or not: the tie-break. */
  readonly specialtyYears: number;
}

export type FitFactor = Exclude<MatchFactor, 'seat'>;
export type FitGroup = 'general' | 'adequacy' | 'region';
/** What each group counts for, in points of 100. */
export type GroupWeights = Readonly<Record<FitGroup, number>>;

/**
 * The three sub-criteria a Request for Proposals scores an expert on (the
 * Data Sheet's "general qualifications", "adequacy for the assignment",
 * "experience in the region and language"), at the weights most give them.
 */
export const EXPERT_FIT_GROUP_WEIGHTS: GroupWeights = {
  general: 25,
  adequacy: 60,
  region: 15,
};

const FACTOR_GROUP: Readonly<Record<FitFactor, FitGroup>> = {
  title: 'adequacy',
  specific: 'adequacy',
  similar: 'adequacy',
  experience: 'general',
  education: 'general',
  field: 'general',
  languages: 'region',
  region: 'region',
};

/** A required factor weighs twice a welcome one. */
const REQUIRED_WEIGHT = 2;
const PREFERRED_WEIGHT = 1;
const EVIDENCE_LENGTH = 160;

/** One factor held against a profile, with the share of it the profile shows (0 to 1). */
export type Assessed = MatchFactorResult & {
  readonly factor: FitFactor;
  readonly credit: number;
};

export interface AssessedDetails {
  readonly preferred?: boolean;
  readonly asked?: number | null;
  readonly held?: number | null;
  /** The profile's own words the outcome rests on; cut where it runs long. */
  readonly evidence?: string | null;
  /** Defaults to all of it for `met` and none of it otherwise. */
  readonly credit?: number;
}

export function assess(
  factor: FitFactor,
  outcome: MatchOutcome,
  details: AssessedDetails = {},
): Assessed {
  const evidence = details.evidence ?? null;
  return {
    factor,
    outcome,
    preferred: details.preferred ?? false,
    asked: details.asked ?? null,
    held: details.held ?? null,
    evidence:
      evidence === null || evidence.length <= EVIDENCE_LENGTH
        ? evidence
        : `${evidence.slice(0, EVIDENCE_LENGTH - 1)}…`,
    credit: details.credit ?? (outcome === 'met' ? 1 : 0),
  };
}

/** Years held against years asked: met, or short of them (`partial`, by the share). */
export function yearsShown(
  factor: FitFactor,
  asked: number,
  held: number,
  evidence: string | null,
): Assessed {
  return held >= asked
    ? assess(factor, 'met', { asked, held, evidence })
    : assess(factor, 'partial', { asked, held, evidence, credit: held / asked });
}

const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);
const weightOf = (entry: Assessed): number =>
  entry.preferred ? PREFERRED_WEIGHT : REQUIRED_WEIGHT;

const shown = (entry: MatchFactorResult): MatchFactorResult => ({
  factor: entry.factor,
  outcome: entry.outcome,
  preferred: entry.preferred,
  asked: entry.asked,
  held: entry.held,
  evidence: entry.evidence,
});

/**
 * The score, the coverage and the rank of what was assessed. Each group
 * counts by its weight (the document's own, where its Data Sheet gives them), and within a group a required factor twice a welcome
 * one. The score is taken over what the profile says anything about; the
 * rank over everything asked, so that an expert shown to meet three things
 * stands before one whose headline is all that is known.
 */
export function grade(
  assessed: readonly Assessed[],
  weights: GroupWeights = EXPERT_FIT_GROUP_WEIGHTS,
): Omit<ExpertFit, 'specialtyYears'> {
  let scored = 0;
  let scoredOf = 0;
  let covered = 0;
  let ranked = 0;
  let asked = 0;
  for (const group of ['general', 'adequacy', 'region'] as const) {
    const entries = assessed.filter((entry) => FACTOR_GROUP[entry.factor] === group);
    if (entries.length === 0) {
      continue;
    }
    const weight = weights[group];
    const known = entries.filter((entry) => entry.outcome !== 'unknown');
    const askedWeight = sum(entries.map(weightOf));
    const knownWeight = sum(known.map(weightOf));
    const credit = sum(known.map((entry) => weightOf(entry) * entry.credit));
    const missed = sum(known.filter((entry) => entry.outcome === 'unmet').map(weightOf));
    asked += weight;
    covered += (weight * knownWeight) / askedWeight;
    ranked += (weight * (credit - missed)) / askedWeight;
    if (knownWeight > 0) {
      scored += (weight * credit) / knownWeight;
      scoredOf += weight;
    }
  }
  // Titles name one role in many words: other titles lower the score, they do not cap it.
  const gap = assessed.some(
    (entry) => !entry.preferred && entry.outcome === 'unmet' && entry.factor !== 'title',
  );
  const score = scoredOf === 0 ? 0 : Math.round((100 * scored) / scoredOf);
  return {
    score: gap ? Math.min(score, MAX_SCORE_WITH_GAP) : score,
    coverage: asked === 0 ? 0 : Math.round((100 * covered) / asked) / 100,
    evidence: asked === 0 ? 0 : Math.round((10_000 * ranked) / asked) / 10_000,
    factors: [
      // The seat is why the expert is a candidate at all.
      { factor: 'seat', outcome: 'met', preferred: false, asked: null, held: null, evidence: null },
      ...assessed.map(shown),
    ],
  };
}

/**
 * Best fit first, by the evidence for it: an expert shown to meet three
 * things stands before one whose headline is all that is known, who stands
 * before one shown to lack the experience. Ties go to the higher score, then
 * to the longer record in the specialty.
 */
export function compareExpertFits(left: ExpertFit, right: ExpertFit): number {
  return (
    right.evidence - left.evidence ||
    right.score - left.score ||
    right.specialtyYears - left.specialtyYears
  );
}
