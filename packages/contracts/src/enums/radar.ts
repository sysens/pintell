import { z } from 'zod';

/**
 * The tender risk radar (docs/RADAR.md): deterministic checks over a notice,
 * its award, its buyer's procurement history and its project's health. A
 * signal is a question to ask before bidding, never a finding of wrongdoing.
 */

/**
 * Bumped whenever a threshold or a rule changes what a radar reports, so a
 * stored result computed under older rules is recomputed rather than shown,
 * and lists and filters read only results computed under these rules.
 */
export const RADAR_RULES_VERSION = 8;

/**
 * The Inspection Panel register is refreshed weekly; older than this, the
 * daily sweep refreshes it first and the operator console marks it stale.
 */
export const RADAR_PANEL_STALE_DAYS = 8;

/**
 * A debarment list confirmed longer ago than this vouches for nobody: the
 * sanction checks stop screening against it, and the page marks its date stale.
 */
export const RADAR_SANCTIONS_STALE_DAYS = 14;

/** What a radar judges: this notice, its award, the buyer's history, the project. */
export const RADAR_SCOPES = ['notice', 'award', 'buyer', 'project'] as const;
export const radarScopeSchema = z.enum(RADAR_SCOPES);
export type RadarScope = z.infer<typeof radarScopeSchema>;

/**
 * What a radar measures against: a written bank rule, the distribution of
 * comparable tenders, or two published facts that should agree.
 */
export const RADAR_BASES = ['rule', 'peer', 'fact'] as const;
export const radarBasisSchema = z.enum(RADAR_BASES);
export type RadarBasis = z.infer<typeof radarBasisSchema>;

export const RADAR_CODES = [
  // notice
  'submission_period',
  'deadline_text',
  'reference_text',
  'contact_email_text',
  'webmail_contact',
  'amendment',
  'retender',
  'restrictive_criteria',
  'regulations_edition',
  // award
  'single_bid',
  'lowest_bid_not_awarded',
  'price_above_evaluated',
  'price_above_estimate',
  'mass_rejection',
  'sanctioned_participant',
  'direct_selection',
  // buyer
  'supplier_concentration',
  'direct_selection_share',
  'single_bid_share',
  'short_submission_share',
  'mass_rejection_share',
  'retender_frequency',
  'sanctioned_participants',
  'award_anomalies',
  // project
  'isr_rating',
  'disbursement_lag',
  'closing_extension',
  'cancellation',
  'idle_financing',
  'team_lead_change',
  'inspection_panel',
] as const;
export const radarCodeSchema = z.enum(RADAR_CODES);
export type RadarCode = z.infer<typeof radarCodeSchema>;

/**
 * `clear` means the check ran on the data it names and found nothing;
 * `not_checked` means the data was missing, which is never read as clean.
 */
export const RADAR_OUTCOMES = ['signal', 'clear', 'not_checked', 'not_applicable'] as const;
export const radarOutcomeSchema = z.enum(RADAR_OUTCOMES);
export type RadarOutcome = z.infer<typeof radarOutcomeSchema>;

export const RADAR_SEVERITIES = ['high', 'medium', 'low', 'info'] as const;
export const radarSeveritySchema = z.enum(RADAR_SEVERITIES);
export type RadarSeverity = z.infer<typeof radarSeveritySchema>;

/**
 * The tender list's radar filter: tenders whose own or award checks raised at
 * least this level (`medium` keeps medium and high). Lower levels are context
 * and filter nothing out.
 */
export const RADAR_LEVEL_FILTERS = ['high', 'medium'] as const;
export const radarLevelFilterSchema = z.enum(RADAR_LEVEL_FILTERS);
export type RadarLevelFilter = z.infer<typeof radarLevelFilterSchema>;

/**
 * `verified`: the fact is printed in the quoted source. `inferred`: a
 * pattern drawn from such facts. `human_check`: a possible match a person
 * must confirm (a similar name, criteria that may be tailored).
 */
export const RADAR_CONFIDENCES = ['verified', 'inferred', 'human_check'] as const;
export const radarConfidenceSchema = z.enum(RADAR_CONFIDENCES);
export type RadarConfidence = z.infer<typeof radarConfidenceSchema>;

/** Why a radar did not run or does not apply; the client words each one. */
export const RADAR_REASONS = [
  'not_world_bank',
  'not_opportunity',
  'not_award',
  'no_publication_date',
  'no_deadline',
  'amended_publication_date',
  'individual_consultant',
  'no_reoi',
  'no_rule_for_method',
  'no_body_text',
  'no_contact_email',
  'no_reference',
  'no_award',
  'non_competitive_method',
  'not_price_based',
  'currency_mismatch',
  'inconsistent_prices',
  'no_prices',
  'no_estimate',
  'too_few_bidders',
  'no_sanctions_list',
  'stale_sanctions_list',
  'no_project',
  'too_few_awards',
  'too_few_notices',
  'no_isr',
  'isr_unparsed',
  'no_disbursement_table',
  'no_key_dates',
  'no_ratings',
  'no_team_lead_history',
  'no_panel_data',
  'no_fx_rate',
  'no_fx_rate_on_date',
] as const;
export const radarReasonSchema = z.enum(RADAR_REASONS);
export type RadarReason = z.infer<typeof radarReasonSchema>;

/** Each finding's message template; its facts fill the template's slots. */
export const RADAR_FINDING_KINDS = [
  'submission_period_short',
  'submission_period_typo',
  'deadline_date_differs',
  'deadline_time_differs',
  'deadline_time_not_stated',
  'reference_differs',
  'contact_email_differs',
  'webmail_contact',
  'webmail_contact_buyer',
  'amended_in_place',
  'retender_method_change',
  'retender_same_method',
  'criteria_long_experience',
  'criteria_many_similar',
  'criteria_country_experience',
  'criteria_local_licence',
  'criteria_turnover',
  'criteria_buyer_reoi',
  'regulations_older_edition',
  'regulations_superseded_edition',
  'single_bid',
  'lowest_bid_not_awarded',
  'price_above_evaluated',
  'price_above_evaluated_tax',
  'price_above_evaluated_multiple',
  'price_above_estimate',
  'mass_rejection',
  'sanctioned_name_match',
  'sanctioned_name_similar',
  'direct_selection_large',
  'direct_selection_un_agency',
  'supplier_concentration',
  'incumbent',
  'direct_selection_share',
  'single_bid_share',
  'short_submission_share',
  'mass_rejection_share',
  'retender_frequency',
  'isr_rating_downgrade',
  'isr_rating_unsatisfactory',
  'disbursement_lag',
  'closing_extension',
  'cancellation',
  'idle_financing',
  'team_lead_change',
  'inspection_panel_case',
  'inspection_panel_document',
  'inspection_panel_country',
] as const;
export const radarFindingKindSchema = z.enum(RADAR_FINDING_KINDS);
export type RadarFindingKind = z.infer<typeof radarFindingKindSchema>;

/** Where a quoted piece of evidence comes from. */
export const RADAR_EVIDENCE_KINDS = [
  'notice_text',
  'notice_fields',
  'award_text',
  'isr',
  'sanctions_list',
  'panel_case',
  'computed',
] as const;
export const radarEvidenceKindSchema = z.enum(RADAR_EVIDENCE_KINDS);
export type RadarEvidenceKind = z.infer<typeof radarEvidenceKindSchema>;
