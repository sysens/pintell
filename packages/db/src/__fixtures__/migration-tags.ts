/**
 * Every migration, in the order the migrator applies them (meta/_journal.json).
 * A new migration is added here by hand: the list is what a test holds the
 * journal and the folder against, so a migration nobody listed fails it.
 */
export const MIGRATION_TAGS: readonly string[] = [
  '0000_extensions',
  '0001_initial',
  '0002_expert_type_depth',
  '0003_bid_reference_trgm',
  '0004_award_bidder_name_trgm',
  '0005_console_parity',
  '0006_token_reservations',
  '0007_opportunity_model',
  '0008_source_logos',
  '0009_extracted_evaluation',
  '0010_legacy_office_formats',
  '0011_notice_content_changed_at',
  '0012_manual_notices',
  '0013_familiar_wind_dancer',
  '0014_compliance_criteria',
  '0015_ai_calls',
  '0016_analysis_requests',
  '0017_evidence_documents',
  '0018_tender_rules',
  '0019_jv_partners',
  '0020_sanctions',
  '0021_similarity',
  '0022_public_spend_holds',
  '0023_ifi_mirror',
  '0024_position_profile',
  '0025_expert_searches',
  '0026_ifi_extended_sources',
  '0027_scan_transcription',
  '0028_row_scan_check',
  '0029_expert_search_evidence',
  '0030_expert_lookups',
  '0031_tender_audit_fixes',
];
