import { z } from 'zod';

/**
 * Enums introduced with the HTTP contract. They name states the database, the
 * worker and both front ends must agree on, so they live beside the other
 * shared enums rather than inside one endpoint's schema.
 */

/** What a notice said an address is for, when it said anything. */
export const CONTACT_PURPOSES = ['submission', 'enquiry', 'tor'] as const;
export const contactPurposeSchema = z.enum(CONTACT_PURPOSES);
export type ContactPurpose = z.infer<typeof contactPurposeSchema>;

/** Where a contact entry was read from; decides how much it can be trusted. */
export const CONTACT_ORIGINS = [
  'notice_fields',
  'notice_body',
  'project_feed',
  'project_esrs',
] as const;
export const contactOriginSchema = z.enum(CONTACT_ORIGINS);
export type ContactOrigin = z.infer<typeof contactOriginSchema>;

/**
 * How the Terms of Reference can be obtained, read out of the notice text:
 * a link, an address to request it from, only a mention, or nothing at all.
 */
export const TOR_STATES = ['link', 'email', 'mention', 'none'] as const;
export const torStateSchema = z.enum(TOR_STATES);
export type TorState = z.infer<typeof torStateSchema>;

/** A URL found in a notice body, labelled by the sentence that introduced it. */
export const NOTICE_LINK_KINDS = ['tor', 'bidding', 'other'] as const;
export const noticeLinkKindSchema = z.enum(NOTICE_LINK_KINDS);
export type NoticeLinkKind = z.infer<typeof noticeLinkKindSchema>;

/**
 * Processing pipeline position of one document, orthogonal to its fetch
 * `DocumentStatus`: a fetched document is still `parsing` until its text is
 * stored, then `extracting` and `indexing` before it is `ready`.
 */
export const DOCUMENT_STAGES = [
  'awaiting_upload',
  'queued',
  'fetching',
  'parsing',
  'extracting',
  'indexing',
  'ready',
  'failed',
] as const;
export const documentStageSchema = z.enum(DOCUMENT_STAGES);
export type DocumentStage = z.infer<typeof documentStageSchema>;

/** Whether the extraction pipeline has read a notice (or a document) yet. */
export const EXTRACTION_STATES = ['none', 'queued', 'running', 'done', 'failed'] as const;
export const extractionStateSchema = z.enum(EXTRACTION_STATES);
export type ExtractionState = z.infer<typeof extractionStateSchema>;

/** Sections the requirement list is grouped into, in display order. */
export const REQUIREMENT_GROUPS = [
  'eligibility',
  'financial',
  'experience',
  'quality',
  'other',
] as const;
export const requirementGroupSchema = z.enum(REQUIREMENT_GROUPS);
export type RequirementGroup = z.infer<typeof requirementGroupSchema>;

/**
 * Where a requirement was read: the notice itself (its body, or a notice
 * document such as the EOI), or the ToR and the documents read with it.
 */
export const REQUIREMENT_SECTIONS = ['notice', 'tor'] as const;
export const requirementSectionSchema = z.enum(REQUIREMENT_SECTIONS);
export type RequirementSection = z.infer<typeof requirementSectionSchema>;

/** The four axes of the match score (technical task, Module 2). */
export const MATCH_DIMENSIONS = ['sector', 'experience', 'geography', 'financial'] as const;
export const matchDimensionSchema = z.enum(MATCH_DIMENSIONS);
export type MatchDimension = z.infer<typeof matchDimensionSchema>;

/**
 * Stable reason codes behind a match score. The client renders each one as a
 * translated sentence, interpolating the reason's `params`.
 */
export const MATCH_REASON_CODES = [
  'sector_match',
  'sector_related',
  'sector_mismatch',
  'sector_unknown',
  'experience_contracts_met',
  'experience_contracts_short',
  'experience_years_met',
  'experience_years_short',
  'experience_unknown',
  'geography_country_match',
  'geography_region_match',
  'geography_no_presence',
  'geography_unknown',
  'financial_turnover_met',
  'financial_turnover_short',
  'financial_currency_mismatch',
  'financial_unknown',
  'eligibility_passed',
  'eligibility_failed',
  'eligibility_unknown',
  'no_requirements',
] as const;
export const matchReasonCodeSchema = z.enum(MATCH_REASON_CODES);
export type MatchReasonCode = z.infer<typeof matchReasonCodeSchema>;

/**
 * What a cited passage is. `record` is a live row of the tender database, not
 * a passage: the UI links to the tender instead of opening a viewer.
 */
export const CITATION_SOURCE_TYPES = ['notice', 'document', 'award', 'record'] as const;
export const citationSourceTypeSchema = z.enum(CITATION_SOURCE_TYPES);
export type CitationSourceType = z.infer<typeof citationSourceTypeSchema>;

/** Pipeline stages a streamed chat answer reports while it runs. */
export const CHAT_STAGES = ['retrieving', 'reading', 'writing', 'degraded', 'empty'] as const;
export const chatStageSchema = z.enum(CHAT_STAGES);
export type ChatStage = z.infer<typeof chatStageSchema>;

/** Why retrieval ran in a degraded mode. Shown to the user, never hidden. */
export const RETRIEVAL_DEGRADED_REASONS = [
  'embeddings_unavailable',
  'embeddings_failed',
  'vector_search_failed',
  'lexical_search_failed',
] as const;
export const retrievalDegradedReasonSchema = z.enum(RETRIEVAL_DEGRADED_REASONS);
export type RetrievalDegradedReason = z.infer<typeof retrievalDegradedReasonSchema>;

/** In-app notification kinds. Text is rendered client-side from the kind and its data. */
export const NOTIFICATION_KINDS = [
  'saved_search_match',
  'deadline_reminder',
  'document_ready',
  'document_failed',
  'organization_confirmed',
  'organization_rejected',
  'quota_warning',
  'profile_freshness',
  'radar_signal',
] as const;
export const notificationKindSchema = z.enum(NOTIFICATION_KINDS);
export type NotificationKind = z.infer<typeof notificationKindSchema>;

/** Enrichment steps an operator can trigger by hand (queue `enrich`). */
export const ENRICH_STEPS = [
  'classify',
  'parse_awards',
  'sync_projects',
  'enrich_websites',
  'enrich_team_leads',
] as const;
export const enrichStepSchema = z.enum(ENRICH_STEPS);
export type EnrichStep = z.infer<typeof enrichStepSchema>;
