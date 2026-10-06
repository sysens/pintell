import type { RequirementTier, VendorCapability, Verdict } from '@pintell/contracts';

import { singleBid } from '../bid.js';
import type { EvaluationContext } from '../evaluate.js';
import { type EvaluableRequirement, evaluateRequirement } from '../requirement.js';

/**
 * The targets of M3 §6 for a paid pilot — targets, not results: a run is
 * compared with them and reported, never tuned to them.
 */
export const M3_TARGETS = {
  /** Share of the gold set's gate criteria the extraction finds. */
  gateRecall: 0.95,
  /** Share of extracted criteria that are real criteria of the gold set. */
  precision: 0.9,
  /** Gate or minimum criteria passed where the reader says they are not met. */
  gateFalsePass: 0.02,
  /** Similar-work criteria failed where the reader says they are met or open: by design none. */
  semanticFalseFail: 0,
  /** Share of verdicts left unknown. */
  unknownShare: 0.2,
  /** Verdicts that agree with the subject-matter reader. */
  agreement: 0.85,
} as const;

/** One criterion of a labelled tender, as a subject-matter reader wrote it. */
export interface GoldCriterion {
  readonly id: string;
  readonly tier: RequirementTier;
  /** "Similar work": a criterion code cannot fully decide (sector, services, scope). */
  readonly semantic: boolean;
  readonly requirement: EvaluableRequirement;
}

/** One labelled tender: its criteria, a few profiles, and the reader's verdict for each pair. */
export interface GoldCase {
  readonly id: string;
  readonly referenceYear: number;
  readonly criteria: readonly GoldCriterion[];
  readonly profiles: Readonly<Record<string, VendorCapability>>;
  /** Profile name → criterion id → the reader's verdict. */
  readonly expected: Readonly<Record<string, Readonly<Record<string, Verdict>>>>;
}

export interface GoldVerdict {
  readonly caseId: string;
  readonly profile: string;
  readonly criterionId: string;
  readonly tier: RequirementTier;
  readonly semantic: boolean;
  readonly expected: Verdict;
  readonly actual: Verdict;
}

/** The engine's verdict beside the reader's, for every labelled pair of a case. */
export function goldVerdicts(gold: GoldCase): GoldVerdict[] {
  const context: EvaluationContext = {
    fx: null,
    requireEvidence: true,
    strictValueBasis: true,
    referenceYear: gold.referenceYear,
  };
  return Object.entries(gold.expected).flatMap(([profile, verdicts]) => {
    const capability = gold.profiles[profile];
    if (capability === undefined) {
      return [];
    }
    return gold.criteria.flatMap((criterion) => {
      const expected = verdicts[criterion.id];
      if (expected === undefined) {
        return [];
      }
      const actual = evaluateRequirement(
        criterion.requirement,
        singleBid(capability),
        context,
      ).verdict;
      return [
        {
          caseId: gold.id,
          profile,
          criterionId: criterion.id,
          tier: criterion.tier,
          semantic: criterion.semantic,
          expected,
          actual,
        },
      ];
    });
  });
}

export interface VerdictMetrics {
  readonly total: number;
  readonly agreement: number;
  readonly gateFalsePass: number;
  readonly semanticFalseFail: number;
  readonly unknownShare: number;
  /** The pairs behind the two errors that matter most, for the report. */
  readonly falsePasses: readonly GoldVerdict[];
  readonly semanticFalseFails: readonly GoldVerdict[];
}

const share = (part: number, whole: number): number => (whole === 0 ? 0 : part / whole);

export function verdictMetrics(rows: readonly GoldVerdict[]): VerdictMetrics {
  const deciding = rows.filter((row) => row.tier === 'gate' || row.tier === 'minimum');
  const falsePasses = deciding.filter(
    (row) => row.actual === 'satisfied' && row.expected !== 'satisfied',
  );
  const semantic = rows.filter((row) => row.semantic);
  const semanticFalseFails = semantic.filter(
    (row) => row.actual === 'failed' && row.expected !== 'failed',
  );
  return {
    total: rows.length,
    agreement: share(rows.filter((row) => row.actual === row.expected).length, rows.length),
    gateFalsePass: share(falsePasses.length, deciding.length),
    semanticFalseFail: share(semanticFalseFails.length, semantic.length),
    unknownShare: share(rows.filter((row) => row.actual === 'unknown').length, rows.length),
    falsePasses,
    semanticFalseFails,
  };
}

/** A criterion as the comparison of extraction with the gold set reads it. */
export interface LabelledKey {
  readonly key: string;
  readonly tier: RequirementTier | null;
}

/**
 * Extraction against the reader's criteria of one tender, matched by key:
 * how many of the gate criteria it found, and how many of its rows are real.
 */
export function extractionMetrics(
  labelled: readonly LabelledKey[],
  extracted: readonly LabelledKey[],
): { readonly gateRecall: number; readonly precision: number } {
  const found = new Set(extracted.map((entry) => entry.key));
  const real = new Set(labelled.map((entry) => entry.key));
  const gates = labelled.filter((entry) => entry.tier === 'gate');
  return {
    gateRecall: share(gates.filter((entry) => found.has(entry.key)).length, gates.length),
    precision: share(extracted.filter((entry) => real.has(entry.key)).length, extracted.length),
  };
}
