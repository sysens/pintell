import type {
  AppliesTo,
  ConsultingAudience,
  ExpressionNode,
  NotApplicableReason,
  OrganizationKind,
} from '@pintell/contracts';

/**
 * Whether a criterion can apply to this bidder at all.
 *
 * A notice inviting individual consultants is answered by one person, who
 * has no annual turnover, no audited statements and no joint-venture
 * partners; asking a sole expert for them would leave the bid permanently
 * "incomplete" on questions nobody can answer. Such criteria are shown as not
 * applicable and take no part in the status or the score. The reverse holds
 * where it is unambiguous: a degree read as the bidder's own value cannot be
 * held by a firm bidding on a notice for firms (the firm's experts hold
 * degrees, and a tree about them reads the `experts` collection instead).
 *
 * Both sides must be known. An undeclared organization kind, or a notice that
 * does not say whom it invites, leaves every criterion applicable: an unknown
 * is never turned into an exemption.
 */
export interface BidderContext {
  /** Whom the notice invites; null when it does not say. */
  readonly audience: ConsultingAudience | null;
  /** What the bidding organization is (`individual`: a sole expert); null when undeclared. */
  readonly bidderKind: OrganizationKind | null;
}

/** Criteria that only a firm can meet: its finances, its securities, its assets. */
export const FIRM_ONLY_KEYS: ReadonlySet<string> = new Set([
  'annual_turnover_avg',
  'liquid_assets',
  'financial_resources_access',
  'audited_financial_statements_years',
  'bid_security',
  'equipment',
]);

/** Criteria that only a person can meet when read as the bidder's own value. */
export const INDIVIDUAL_ONLY_KEYS: ReadonlySet<string> = new Set(['academic_degree']);

export interface ApplicabilityInput {
  readonly key: string;
  readonly appliesTo: AppliesTo;
  readonly expression: ExpressionNode;
}

/** Why the criterion cannot apply to this bidder, or null when it applies. */
export function notApplicableReason(
  requirement: ApplicabilityInput,
  context: BidderContext | null | undefined,
): NotApplicableReason | null {
  if (context === null || context === undefined) {
    return null;
  }
  const { audience, bidderKind } = context;
  if (audience === 'individual' && bidderKind === 'individual') {
    // A joint-venture rule has no meaning for a person bidding alone.
    return FIRM_ONLY_KEYS.has(requirement.key) || requirement.appliesTo !== 'single'
      ? 'firm_only'
      : null;
  }
  if (audience === 'firm' && bidderKind !== null && bidderKind !== 'individual') {
    return INDIVIDUAL_ONLY_KEYS.has(requirement.key) && requirement.expression.kind === 'scalar'
      ? 'individual_only'
      : null;
  }
  return null;
}
