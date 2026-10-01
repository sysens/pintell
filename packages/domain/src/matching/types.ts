import type {
  AssessmentStatus,
  ConsultingAudience,
  ConsultingSubcategory,
  MatchDimension,
  MatchReasonCode,
  Money,
  OrganizationKind,
  TenderCategory,
  VendorCapability,
} from '@pintell/contracts';

/**
 * Values the client interpolates into the translated sentence (the reason
 * codes and dimensions are the HTTP contract's own `MATCH_REASON_CODES` and
 * `MATCH_DIMENSIONS`, so a code the client cannot translate fails to compile).
 * Never English prose; empty when a code needs nothing.
 */
export type MatchReasonParams = Readonly<Record<string, string | number>>;

export interface MatchReason {
  readonly code: MatchReasonCode;
  readonly params: MatchReasonParams;
}

export interface MatchTender {
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  /** Who may answer a consulting notice; null when not determined. */
  readonly audience?: ConsultingAudience | null;
  /** Every country the notice is filed under. */
  readonly countries: readonly string[];
  readonly estimatedValue: Money | null;
}

export interface MatchOrganization {
  /** The directions the organization works in. */
  readonly sectors: readonly TenderCategory[];
  /** Consulting trades, when the organization declared them. */
  readonly subcategories?: readonly ConsultingSubcategory[];
  /** Where it is registered or has an office. */
  readonly countries: readonly string[];
  readonly kind: OrganizationKind;
}

/** The compliance engine's assessment of this vendor against this tender. */
export interface MatchAssessment {
  readonly status: AssessmentStatus;
  /** Weighted fraction of criteria established, 0..1. */
  readonly score: number;
  /** Weighted fraction still reachable by settling what is unknown, 0..1. */
  readonly ceiling: number;
}

/**
 * Exchange rates, injected by the caller. Structurally the compliance engine's
 * `FxRates`, so the API hands one object to both and the two can never convert
 * differently: a rate is how many units of `to` one unit of `from` buys, and
 * null means no rate is known.
 */
export interface FxRates {
  getRate(from: string, to: string): number | null;
}

export interface MatchInput {
  readonly tender: MatchTender;
  readonly organization: MatchOrganization;
  readonly capability: VendorCapability;
  readonly assessment?: MatchAssessment | null;
  /** Cosine similarity of tender and vendor profile from the vector index, 0..1. */
  readonly semanticSimilarity?: number | null;
  readonly fx?: FxRates | null;
  /** When given, only contracts completed within the recency window count as experience. */
  readonly asOf?: Date | null;
}

export interface DimensionScore {
  /** 0–100 integer, or null when unknown — then excluded from the weighted mean, never read as 0. */
  readonly score: number | null;
  readonly weight: number;
  readonly reasons: readonly MatchReason[];
}

export interface MatchResult {
  /** 0–100 integer: the weighted mean of the known dimensions, capped when a gate failed. */
  readonly score: number;
  /** `blocked` -> false, `eligible` -> true, otherwise null (never read as false). */
  readonly hardEligibilityPass: boolean | null;
  /** Share of the total weight that was known, 0..1: how much the score rests on. */
  readonly coverage: number;
  readonly breakdown: Readonly<Record<MatchDimension, DimensionScore>>;
  /** Every reason, most decisive first, for the explanation. */
  readonly reasons: readonly MatchReason[];
}

/** What each dimension scorer returns before weighting. */
export interface DimensionOutcome {
  readonly score: number | null;
  readonly reasons: readonly MatchReason[];
  /** Set when the dimension found a gate the whole score must respect. */
  readonly gate?: 'audience_mismatch';
}
