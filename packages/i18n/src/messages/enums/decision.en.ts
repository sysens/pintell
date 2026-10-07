import type {
  AmbiguityFlag,
  GateKind,
  JvEvaluation,
  Recommendation,
  RequirementTier,
} from '@pintell/contracts';

interface DecisionEnumLabels {
  readonly gateKind: Readonly<Record<GateKind, string>>;
  readonly recommendation: Readonly<Record<Recommendation, string>>;
  readonly requirementTier: Readonly<Record<RequirementTier, string>>;
  readonly ambiguityFlag: Readonly<Record<AmbiguityFlag, string>>;
  readonly jvEvaluation: Readonly<Record<JvEvaluation, string>>;
}

/**
 * The decision card's vocabulary (M3 §1–§4): the system gates, the advice,
 * the tiers a criterion falls in, what a tender's wording leaves open, and how
 * it measures a joint venture.
 */
export const decisionEnumsEn = {
  gateKind: {
    deadline: 'Deadline',
    eligibility: 'Eligible country',
    registration: 'Bank registration',
    language: 'Submission language',
    debarment: 'Debarment',
    jv_rules: 'Joint-venture rules',
    bidder_kind: 'Who may bid',
  },
  recommendation: {
    submit: 'Submit an EOI',
    complete_profile: 'Complete your profile first',
    clarify: 'Ask the client before you submit',
    consider_jv: 'Do not submit alone: consider a joint venture',
    do_not_submit: 'Do not submit',
    closed: 'The deadline has passed',
  },
  requirementTier: {
    gate: 'Gate criterion',
    minimum: 'Minimum criterion',
    graded: 'Graded criterion',
    strategic: 'Bidding rule',
  },
  ambiguityFlag: {
    value_basis_unclear: 'Contract or project value unclear',
    jv_application_unclear: 'Per member or combined for a joint venture unclear',
    period_unclear: 'Period of the experience unclear',
    role_unclear: 'Role the firm must have held unclear',
    scope_unclear: 'What counts as similar work unclear',
    threshold_unclear: 'Threshold unclear',
    currency_unclear: 'Currency unclear',
    versions_conflict: 'Language versions disagree',
  },
  jvEvaluation: {
    combined: 'Members’ experience combined',
    each_member: 'Each member separately',
    lead_only: 'Lead member only',
  },
} as const satisfies DecisionEnumLabels;
