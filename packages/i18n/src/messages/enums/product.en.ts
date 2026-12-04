import type {
  ChatStage,
  CitationSourceType,
  ContactOrigin,
  ContactPurpose,
  DocumentStage,
  EnrichStep,
  ExtractionState,
  MatchDimension,
  MatchReasonCode,
  NoticeLinkKind,
  NotificationKind,
  RequirementGroup,
  RetrievalDegradedReason,
  TorState,
} from '@pintell/contracts';

interface ProductEnumLabels {
  readonly contactPurpose: Readonly<Record<ContactPurpose, string>>;
  readonly contactOrigin: Readonly<Record<ContactOrigin, string>>;
  readonly torState: Readonly<Record<TorState, string>>;
  readonly noticeLinkKind: Readonly<Record<NoticeLinkKind, string>>;
  readonly documentStage: Readonly<Record<DocumentStage, string>>;
  readonly extractionState: Readonly<Record<ExtractionState, string>>;
  readonly requirementGroup: Readonly<Record<RequirementGroup, string>>;
  readonly matchDimension: Readonly<Record<MatchDimension, string>>;
  readonly matchReason: Readonly<Record<MatchReasonCode, string>>;
  readonly citationSourceType: Readonly<Record<CitationSourceType, string>>;
  readonly chatStage: Readonly<Record<ChatStage, string>>;
  readonly retrievalDegradedReason: Readonly<Record<RetrievalDegradedReason, string>>;
  readonly notificationKind: Readonly<Record<NotificationKind, string>>;
  readonly enrichStep: Readonly<Record<EnrichStep, string>>;
}

/**
 * `matchReason` holds a short label per reason code; sentences that
 * interpolate a reason's `params` belong to the screen that shows them.
 */
export const productEnumsEn = {
  contactPurpose: {
    submission: 'Send submissions here',
    enquiry: 'Questions',
    tor: 'Request the Terms of Reference',
  },
  contactOrigin: {
    notice_fields: 'The notice’s contact fields',
    notice_body: 'The notice text',
    project_feed: 'The project record',
    project_esrs: 'The project’s ESRS',
  },
  torState: {
    link: 'Link published',
    email: 'Available on request by e-mail',
    mention: 'Mentioned, but no link or address',
    none: 'Not mentioned',
  },
  noticeLinkKind: {
    tor: 'Terms of Reference',
    bidding: 'Bidding document',
    other: 'Link from the notice',
  },
  documentStage: {
    awaiting_upload: 'Waiting for the upload',
    queued: 'Queued',
    fetching: 'Downloading',
    parsing: 'Reading the text',
    extracting: 'Reading the requirements',
    indexing: 'Preparing for search',
    ready: 'Ready',
    failed: 'Failed',
  },
  extractionState: {
    none: 'Not read yet',
    queued: 'Queued',
    running: 'Being read',
    done: 'Read',
    failed: 'Failed',
  },
  requirementGroup: {
    eligibility: 'Eligibility',
    financial: 'Financial capacity',
    experience: 'Experience',
    quality: 'Quality and credentials',
    other: 'Other requirements',
  },
  matchDimension: {
    sector: 'Tender category',
    experience: 'Experience',
    geography: 'Geography',
    financial: 'Financial capacity',
  },
  matchReason: {
    sector_match: 'You work in this category',
    sector_related: 'You work in a related category',
    sector_mismatch: 'You do not work in this category',
    sector_unknown: 'Your categories of work are not stated',
    experience_contracts_met: 'Enough similar contracts',
    experience_contracts_short: 'Fewer similar contracts than required',
    experience_years_met: 'Enough years of experience',
    experience_years_short: 'Fewer years of experience than required',
    experience_unknown: 'Experience not established',
    geography_country_match: 'You have worked in this country',
    geography_region_match: 'You have worked in this region',
    geography_no_presence: 'No work in this country or region yet',
    geography_unknown: 'Geography not established',
    financial_turnover_met: 'Turnover meets the requirement',
    financial_turnover_short: 'Turnover below the requirement',
    financial_currency_mismatch: 'Amounts in different currencies, no exchange rate available',
    financial_unknown: 'Financial capacity not established',
    eligibility_passed: 'Every mandatory requirement is met',
    eligibility_failed: 'A mandatory requirement is not met',
    eligibility_unknown: 'Mandatory requirements not established yet',
    no_requirements: 'No requirements read from this tender yet',
  },
  citationSourceType: {
    notice: 'Notice text',
    document: 'Document',
    award: 'Contract award',
    record: 'Tender record',
  },
  chatStage: {
    retrieving: 'Searching the archive…',
    reading: 'Reading the sources…',
    writing: 'Writing the answer…',
    degraded: 'Answering from keyword matches only',
    empty: 'Nothing relevant found',
  },
  retrievalDegradedReason: {
    embeddings_unavailable:
      'Found by keywords: the question was turned into English search words for the notice texts and documents.',
    embeddings_failed:
      'The question could not be prepared for meaning search, so these are keyword matches.',
    vector_search_failed:
      'The meaning index is unreachable, so these are keyword matches. Nothing is lost; the index can be rebuilt.',
    lexical_search_failed: 'Keyword search failed, so only meaning matches are shown.',
  },
  notificationKind: {
    saved_search_match: 'New tenders for a saved search',
    deadline_reminder: 'A deadline is approaching',
    document_ready: 'Document processed',
    document_failed: 'Document could not be processed',
    organization_confirmed: 'Organization confirmed',
    organization_rejected: 'Organization not approved',
    quota_warning: 'Monthly allowance running low',
    profile_freshness: 'Profile needs updating',
    radar_signal: 'High risk signal',
  },
  enrichStep: {
    classify: 'Classify tenders',
    parse_awards: 'Parse contract awards',
    sync_projects: 'Refresh projects',
    enrich_websites: 'Find winners’ websites',
    enrich_team_leads: 'Look up team leads',
  },
} as const satisfies ProductEnumLabels;
