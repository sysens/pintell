import type { Declaration, Locale, VendorCapability } from '@pintell/contracts';
import {
  type AssessableRequirement,
  assess,
  type Assessment,
  type Bid,
  bidOf,
  type BidderContext,
  type FxRates,
  isAwaitingReview,
  singleBid,
  type AssessmentRules,
} from '@pintell/domain/compliance';

import { labelIn } from './requirement-view.js';
import type { NoticeFacts } from './requirements.repository.js';
import { NO_SIMILAR_RECORDS, type SimilarRecords } from './similarity.repository.js';
import type { ComplianceScoreRow } from './scores.repository.js';
import type { VendorFacts } from './vendor.repository.js';
import type { VisibleRequirement } from './visible-requirements.js';

/** A visible row as the engine reads it, carrying the row it came from. */
export interface Evaluable extends AssessableRequirement {
  readonly row: VisibleRequirement;
}

export interface EngineRun {
  /**
   * The verdicts shown. Each carries the engine's own verdict beside it
   * (`engineVerdict`): a declaration only ever settles what the engine left
   * unknown, so one assessment holds both readings.
   */
  readonly final: Assessment<Evaluable>;
}

/** The bid being assessed and whether it is the stored profile (only that one is cached). */
export interface BidChoice {
  readonly bid: Bid;
  readonly isStoredProfile: boolean;
}

/**
 * Who bids. The saved profile alone by default; a what-if `capability` in its
 * place; or — with `jointVenture` — a two-member joint venture of the saved
 * profile (lead) and the what-if capability as the partner, so the
 * qualification matrix's JV columns are read against both. With `jointVenture`
 * and no partner the bid is still one member, and every JV mode reduces to
 * the single-entity reading.
 */
export function chooseBid(
  vendor: VendorFacts,
  options: { readonly jointVenture: boolean; readonly capability?: VendorCapability | undefined },
): BidChoice {
  if (options.capability === undefined) {
    return { bid: singleBid(vendor.capability, vendor.name), isStoredProfile: true };
  }
  if (!options.jointVenture) {
    return { bid: singleBid(options.capability, vendor.name), isStoredProfile: false };
  }
  return {
    bid: bidOf([
      { name: vendor.name, capability: vendor.capability, isLead: true },
      { name: 'partner', capability: options.capability },
    ]),
    isStoredProfile: false,
  };
}

/** Whom the notice invites and who bids — which criteria can apply to this bidder at all. */
export function bidderContext(notice: NoticeFacts, vendor: VendorFacts): BidderContext {
  return { audience: notice.audience, bidderKind: vendor.kind };
}

export function evaluables(
  rows: readonly VisibleRequirement[],
  locale: Locale,
  similar: SimilarRecords = NO_SIMILAR_RECORDS,
): Evaluable[] {
  return rows.map((row) => ({
    id: row.id,
    key: row.key,
    label: labelIn(row, locale),
    expression: row.expression,
    appliesTo: row.appliesTo,
    isMandatory: row.isMandatory,
    importance: row.importance,
    ambiguityFlags: row.ambiguityFlags,
    similarRecords: similar.get(row.criterionId),
    awaitingReview: isAwaitingReview(row),
    row,
  }));
}

/** One reading of one bid; cheap (pure, in memory). */
export function runAssessment(
  requirements: readonly Evaluable[],
  bid: Bid,
  declarations: ReadonlyMap<string, Declaration>,
  fx: FxRates,
  bidder: BidderContext,
  rules: AssessmentRules,
): EngineRun {
  return { final: assess(requirements, bid, { declarations, fx, bidder, rules }) };
}

/**
 * The list-view cache row; null when nothing counted was assessed (the
 * cached row is then removed: "not assessed" is not zero).
 */
export function complianceScoreRow(
  assessment: Assessment<Evaluable>,
  computedAt: Date,
): ComplianceScoreRow | null {
  if (assessment.status === 'unrated') {
    return null;
  }
  const { score } = assessment;
  return {
    status: assessment.status,
    score: score.score,
    ceiling: score.ceiling,
    earned: score.earned,
    openWeight: score.open,
    lost: score.lost,
    total: score.total,
    requirements: score.counts.total,
    satisfied: score.counts.satisfied,
    blocked: score.blocked,
    selfDeclared: assessment.selfDeclared,
    computedAt,
  };
}
