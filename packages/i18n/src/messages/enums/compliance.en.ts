import type {
  AppliesTo,
  AssessmentStatus,
  CanonicalRequirementKey,
  ComparisonOp,
  Declaration,
  DocumentFormat,
  DocumentKind,
  DocumentOrigin,
  DocumentStatus,
  ExtractionLayer,
  ExtractionRunStatus,
  Grounding,
  Importance,
  NotApplicableReason,
  NoTextReason,
  ProfileFieldKind,
  RequirementStanding,
  ReviewStatus,
  UnknownReason,
  Verdict,
} from '@pintell/contracts';

interface ComplianceEnumLabels {
  readonly documentKind: Readonly<Record<DocumentKind, string>>;
  readonly documentOrigin: Readonly<Record<DocumentOrigin, string>>;
  readonly documentStatus: Readonly<Record<DocumentStatus, string>>;
  readonly documentFormat: Readonly<Record<DocumentFormat, string>>;
  readonly noTextReason: Readonly<Record<NoTextReason, string>>;
  readonly extractionLayer: Readonly<Record<ExtractionLayer, string>>;
  readonly extractionRunStatus: Readonly<Record<ExtractionRunStatus, string>>;
  readonly importance: Readonly<Record<Importance, string>>;
  readonly grounding: Readonly<Record<Grounding, string>>;
  readonly verdict: Readonly<Record<Verdict, string>>;
  readonly assessmentStatus: Readonly<Record<AssessmentStatus, string>>;
  readonly appliesTo: Readonly<Record<AppliesTo, string>>;
  readonly reviewStatus: Readonly<Record<ReviewStatus, string>>;
  readonly declaration: Readonly<Record<Declaration, string>>;
  readonly unknownReason: Readonly<Record<UnknownReason, string>>;
  readonly requirementStanding: Readonly<Record<RequirementStanding, string>>;
  readonly notApplicableReason: Readonly<Record<NotApplicableReason, string>>;
  readonly comparisonOp: Readonly<Record<ComparisonOp, string>>;
  readonly profileFieldKind: Readonly<Record<ProfileFieldKind, string>>;
  readonly requirementKey: Readonly<Record<CanonicalRequirementKey, string>>;
}

export const complianceEnumsEn = {
  documentKind: {
    notice: 'Notice or request for expressions of interest',
    tor: 'Terms of Reference',
    rfp_section: 'Request for proposals section',
    proposal_template: 'Proposal template',
    bidding: 'Bidding document',
    project_doc: 'Project document',
    esrs: 'Environmental and Social Review Summary',
    reference_link: 'Referenced web page',
    other: 'Other document',
  },
  documentOrigin: {
    mirrored: 'Mirrored from a public link',
    uploaded: 'Uploaded by your organization',
    captured: 'Downloaded from the bank’s portal',
  },
  documentStatus: {
    pending: 'Waiting to be fetched',
    awaiting_upload: 'Waiting for the upload',
    fetched: 'Fetched',
    access_denied: 'The host asks for access',
    unreachable: 'The host could not be reached',
    no_text: 'No text layer (a scan)',
    rejected: 'Refused',
  },
  noTextReason: {
    scan: 'No text layer (a scan)',
    archive: 'Archive (not opened)',
    unreadable: 'No readable text',
  },
  documentFormat: {
    pdf: 'PDF',
    docx: 'Word (DOCX)',
    xlsx: 'Excel (XLSX)',
    doc: 'Word 97–2003 (DOC)',
    xls: 'Excel 97–2003 (XLS)',
    html: 'Web page',
    text: 'Plain text',
  },
  extractionLayer: {
    L1: 'Read from the notice by rule',
    L2: 'Extracted from the notice',
    L3: 'Extracted from the tender document',
  },
  extractionRunStatus: {
    running: 'Running',
    ok: 'Completed',
    degraded: 'Completed with a failed layer',
    failed: 'Failed',
  },
  importance: { high: 'Decides eligibility', medium: 'Required', low: 'Preference' },
  grounding: {
    verified: 'Quote found in the source',
    not_found: 'Quote not found in the source',
    unchecked: 'Quote not verified yet',
    value_mismatch: 'Quote found, but its figures differ from the criterion',
  },
  verdict: { satisfied: 'Met', failed: 'Not met', unknown: 'Not established yet' },
  assessmentStatus: {
    unrated: 'Nothing extracted from this notice yet',
    blocked: 'One requirement rules you out',
    incomplete: 'Not established yet',
    eligible: 'Meets every requirement we could read',
  },
  appliesTo: {
    single: 'Applies to the bidder',
    jv_combined: 'Applies to all joint-venture parties combined',
    jv_each: 'Applies to each joint-venture party',
    jv_at_least_one: 'Applies to at least one joint-venture party',
  },
  reviewStatus: {
    not_required: 'No review needed',
    pending: 'Awaiting review',
    approved: 'Approved',
    rejected: 'Rejected',
  },
  declaration: { yes: 'We meet it', no: 'We do not meet it' },
  unknownReason: {
    missing_value: 'Needs a value you have not declared yet',
    missing_records: 'Needs records you have not declared yet',
    missing_record_fields: 'Details are missing on records you declared',
    currency_mismatch: 'Amounts are in different currencies and no exchange rate is available',
    unit_mismatch: 'Values are in different units',
    stale_rate: 'The only exchange rate available is more than a week old',
    unverified_evidence: 'You meet it on paper, but no evidence document backs the facts yet',
    value_basis_unclear:
      'The tender does not say whether this is the consulting contract or the whole project value',
    ambiguous_criterion: 'The tender itself leaves this criterion open; ask the client',
    stale_fact: 'The fact behind this is out of date; check it again',
    similarity_undecided:
      'Whether this project is similar work is for a reader (or the AI check) to judge',
  },
  requirementStanding: {
    counted: 'Counted',
    not_applicable: 'Does not apply to you',
    awaiting_review: 'Awaiting review',
  },
  notApplicableReason: {
    firm_only: 'Applies to firms only, not to an individual consultant',
    individual_only: 'Applies to an individual consultant, not to a firm',
  },
  comparisonOp: {
    '>=': 'at least',
    '>': 'more than',
    '<=': 'at most',
    '<': 'less than',
    '==': 'equal to',
    '!=': 'other than',
  },
  profileFieldKind: {
    money: 'Amount',
    number: 'Number',
    year: 'Year',
    text: 'Text',
    boolean: 'Yes or no',
    date: 'Date',
    code: 'Choice',
    codes: 'Several choices',
    texts: 'List',
    evidence: 'Evidence documents',
  },
  requirementKey: {
    annual_turnover_avg: 'Average annual turnover',
    liquid_assets: 'Liquid assets or credit lines',
    financial_resources_access: 'Access to financial resources',
    audited_financial_statements_years: 'Years of audited financial statements',
    bid_security: 'Bid security',
    general_experience_years: 'Years of general experience',
    similar_contracts_count: 'Similar contracts completed',
    specific_experience: 'Specific experience',
    key_experts: 'Key experts',
    equipment: 'Equipment',
    legal_registration: 'Legal registration',
    nationality_eligibility: 'Eligible nationality',
    not_debarred: 'Not debarred',
    no_conflict_of_interest: 'No conflict of interest',
    pending_litigation: 'Pending litigation',
    historical_non_performance: 'History of non-performance',
    manufacturer_authorization: 'Manufacturer’s authorization',
    local_presence: 'Local presence',
    quality_certification: 'Quality certification (e.g. ISO 9001)',
    environmental_certification: 'Environmental certification (e.g. ISO 14001)',
    professional_license: 'Professional licence',
    academic_degree: 'Academic degree',
    language_proficiency: 'Language proficiency',
  },
} as const satisfies ComplianceEnumLabels;
