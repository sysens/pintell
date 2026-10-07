import { z } from 'zod';

/** Extraction layers, cheapest first. L1 = rules over the notice, L2 = LLM over the notice, L3 = LLM over documents. */
export const EXTRACTION_LAYERS = ['L1', 'L2', 'L3'] as const;
export const extractionLayerSchema = z.enum(EXTRACTION_LAYERS);
export type ExtractionLayer = z.infer<typeof extractionLayerSchema>;

/**
 * `degraded`: a layer failed but the others produced rows — stored like `ok`,
 * reported apart so a pass that lost L3 does not read as complete.
 */
export const EXTRACTION_RUN_STATUSES = ['running', 'ok', 'degraded', 'failed'] as const;
export const extractionRunStatusSchema = z.enum(EXTRACTION_RUN_STATUSES);
export type ExtractionRunStatus = z.infer<typeof extractionRunStatusSchema>;

/**
 * Why a run was made. A summary call reads a source with the extraction prompt
 * but keeps only the summary, so it is never the notice's latest extraction.
 */
export const EXTRACTION_RUN_PURPOSES = ['extraction', 'summary'] as const;
export const extractionRunPurposeSchema = z.enum(EXTRACTION_RUN_PURPOSES);
export type ExtractionRunPurpose = z.infer<typeof extractionRunPurposeSchema>;

/** How much of the bid one criterion decides — read off the document, never a verdict input. */
export const IMPORTANCE_LEVELS = ['high', 'medium', 'low'] as const;
export const importanceSchema = z.enum(IMPORTANCE_LEVELS);
export type Importance = z.infer<typeof importanceSchema>;

/**
 * Whether the evidence quote was found verbatim in the source. `not_found`
 * rows never reach a vendor, and neither do `value_mismatch` ones: the quote
 * is there, but an amount, count or year of the criterion appears in it in no
 * spelling, so the threshold came from somewhere the quote does not show.
 */
export const GROUNDING_STATES = ['verified', 'not_found', 'unchecked', 'value_mismatch'] as const;
export const groundingSchema = z.enum(GROUNDING_STATES);
export type Grounding = z.infer<typeof groundingSchema>;

/** Three-valued (Kleene) verdict. `unknown` never silently becomes `failed`. */
export const VERDICTS = ['satisfied', 'failed', 'unknown'] as const;
export const verdictSchema = z.enum(VERDICTS);
export type Verdict = z.infer<typeof verdictSchema>;

/** Overall state of one vendor against one tender. */
export const ASSESSMENT_STATUSES = ['unrated', 'blocked', 'incomplete', 'eligible'] as const;
export const assessmentStatusSchema = z.enum(ASSESSMENT_STATUSES);
export type AssessmentStatus = z.infer<typeof assessmentStatusSchema>;

/** Joint-venture qualification semantics carried by every requirement. */
export const APPLIES_TO = ['single', 'jv_combined', 'jv_each', 'jv_at_least_one'] as const;
export const appliesToSchema = z.enum(APPLIES_TO);
export type AppliesTo = z.infer<typeof appliesToSchema>;

/**
 * Human review of a low-confidence extraction (technical task §2.4:
 * extraction_confidence < 0.7 is flagged for review).
 */
export const REVIEW_STATUSES = ['not_required', 'pending', 'approved', 'rejected'] as const;
export const reviewStatusSchema = z.enum(REVIEW_STATUSES);
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;

/** A vendor's own answer to one criterion. */
export const DECLARATIONS = ['yes', 'no'] as const;
export const declarationSchema = z.enum(DECLARATIONS);
export type Declaration = z.infer<typeof declarationSchema>;

/**
 * Why a verdict is `unknown` — lets the UI tell the vendor exactly what to
 * supply. `stale_rate`: a rate exists, but it is older than a verdict may rest on.
 */
export const UNKNOWN_REASONS = [
  'missing_value',
  'missing_records',
  'missing_record_fields',
  'currency_mismatch',
  'unit_mismatch',
  'stale_rate',
  /** The criterion is met only by facts the bidder declared without an evidence document. */
  'unverified_evidence',
  /** The criterion names an amount without saying whether of the consulting contract or the project. */
  'value_basis_unclear',
  /** The tender's own wording leaves the criterion open (flagged at extraction). */
  'ambiguous_criterion',
  /** The fact behind the criterion is past its freshness window (a registration, a screening). */
  'stale_fact',
  /**
   * A project's sector, services or description may or may not be the "similar
   * work" asked for: codes and words alone cannot tell, a reader (or the AI
   * similarity check) can. Never a refusal.
   */
  'similarity_undecided',
] as const;
export const unknownReasonSchema = z.enum(UNKNOWN_REASONS);
export type UnknownReason = z.infer<typeof unknownReasonSchema>;

/**
 * Whether a criterion takes part in the status and the score. A row awaiting
 * operator review, or one that cannot apply to this bidder (a firm's turnover
 * asked of an individual consultant), is shown and never counted.
 */
export const REQUIREMENT_STANDINGS = ['counted', 'not_applicable', 'awaiting_review'] as const;
export const requirementStandingSchema = z.enum(REQUIREMENT_STANDINGS);
export type RequirementStanding = z.infer<typeof requirementStandingSchema>;

/**
 * What a criterion decides, read off the tender (M3 §1): a `gate` excludes a
 * firm that misses it (eligibility, registration, debarment, language); a
 * `minimum` is a pass/fail shortlisting threshold; a `graded` criterion earns
 * points and excludes nobody; a `strategic` rule constrains how to bid (the
 * lead holds the largest JV share) rather than who may. The selection's own
 * rules (one EOI per firm, JVs allowed) are `TenderRules`, not criteria.
 */
export const REQUIREMENT_TIERS = ['gate', 'minimum', 'graded', 'strategic'] as const;
export const requirementTierSchema = z.enum(REQUIREMENT_TIERS);
export type RequirementTier = z.infer<typeof requirementTierSchema>;

/**
 * What a tender's wording leaves open, flagged at extraction (M3 §3). A flag
 * holds the criterion at `unknown` — the firm asks for a clarification — except
 * `value_basis_unclear`, which the engine settles by reading both value bases,
 * and `jv_application_unclear`, which matters only to a joint venture.
 */
export const AMBIGUITY_FLAGS = [
  /** An amount without saying whether of the consulting contract or the whole project. */
  'value_basis_unclear',
  /** Whether a joint venture meets the threshold per member or combined. */
  'jv_application_unclear',
  /** The period the experience must fall in (from when, completed or started). */
  'period_unclear',
  /** The role the firm must have held (lead, member, subconsultant). */
  'role_unclear',
  /** What counts as similar work. */
  'scope_unclear',
  /** The threshold itself (a number cut or garbled in the text). */
  'threshold_unclear',
  /** The currency of an amount. */
  'currency_unclear',
  /** The tender's language versions say different things. */
  'versions_conflict',
] as const;
export const ambiguityFlagSchema = z.enum(AMBIGUITY_FLAGS);
export type AmbiguityFlag = z.infer<typeof ambiguityFlagSchema>;

/** How a tender evaluates a joint venture's experience (M3 §1, "JV qoidalari"). */
export const JV_EVALUATIONS = ['combined', 'each_member', 'lead_only'] as const;
export const jvEvaluationSchema = z.enum(JV_EVALUATIONS);
export type JvEvaluation = z.infer<typeof jvEvaluationSchema>;

/**
 * The checks the system runs itself before any criterion (M3 §4 "Hard gates
 * (kod)"): code reads them off the notice and the profile, never a model.
 */
export const GATE_KINDS = [
  'deadline',
  'eligibility',
  'registration',
  'language',
  'debarment',
  'jv_rules',
  'bidder_kind',
] as const;
export const gateKindSchema = z.enum(GATE_KINDS);
export type GateKind = z.infer<typeof gateKindSchema>;

/** Why a gate came out as it did, for the page to phrase and to say what to do. */
export const GATE_REASONS = [
  'open',
  'closed',
  'no_deadline',
  'member_country',
  'open_to_all',
  'country_not_listed',
  'country_missing',
  'country_unverified',
  'bank_unknown',
  'registered',
  'registration_unverified',
  'registration_stale',
  'registration_lapsed',
  'not_registered',
  'language_held',
  'language_not_held',
  'languages_missing',
  'declared_clear',
  'screened_clear',
  'possible_sanction_match',
  'declared_debarred',
  'not_declared',
  'jv_rule_clear',
  'jv_rule_unclear',
  'jv_not_allowed',
  'bidder_kind_matches',
  'individuals_only',
  'firms_only',
] as const;
export const gateReasonSchema = z.enum(GATE_REASONS);
export type GateReason = z.infer<typeof gateReasonSchema>;

/**
 * What the decision card advises (M3 §4 "Tavsiya"). Never a chance of winning:
 * the shortlist compares firms whose profiles nobody here can see.
 */
export const RECOMMENDATIONS = [
  'submit',
  'complete_profile',
  'clarify',
  'consider_jv',
  'do_not_submit',
  'closed',
] as const;
export const recommendationSchema = z.enum(RECOMMENDATIONS);
export type Recommendation = z.infer<typeof recommendationSchema>;

/**
 * A sanctions screening's outcome (M3 §5). Never "debarred": a name that comes
 * close to a listed one is a possible match for a person to review.
 */
export const SCREENING_RESULTS = ['no_match', 'possible_match'] as const;
export const screeningResultSchema = z.enum(SCREENING_RESULTS);
export type ScreeningResult = z.infer<typeof screeningResultSchema>;

/** Profile facts time has overtaken (M3 §2 "Yangilanish"), for the weekly reminder. */
export const STALE_FACT_KINDS = [
  'registration_check',
  'certificate_expired',
  'turnover_missing',
  'contract_status',
] as const;
export const staleFactKindSchema = z.enum(STALE_FACT_KINDS);
export type StaleFactKind = z.infer<typeof staleFactKindSchema>;

/** Why a criterion does not apply: it binds firms only, or an individual only. */
export const NOT_APPLICABLE_REASONS = ['firm_only', 'individual_only'] as const;
export const notApplicableReasonSchema = z.enum(NOT_APPLICABLE_REASONS);
export type NotApplicableReason = z.infer<typeof notApplicableReasonSchema>;
