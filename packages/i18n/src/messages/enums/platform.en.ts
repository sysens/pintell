import type {
  AccountType,
  AlertFrequency,
  CefrLevel,
  ChatRole,
  ChunkSourceType,
  ConsoleModule,
  Degree,
  IndexStatus,
  LanguageProficiency,
  Locale,
  OrganizationKind,
  OrganizationRole,
  OrganizationStatus,
  PartitionKind,
  PartitionStatus,
  Plan,
  RetrievalMode,
  SyncRunStatus,
  TermKind,
} from '@pintell/contracts';

interface PlatformEnumLabels {
  readonly locale: Readonly<Record<Locale, string>>;
  readonly organizationStatus: Readonly<Record<OrganizationStatus, string>>;
  readonly organizationKind: Readonly<Record<OrganizationKind, string>>;
  readonly accountType: Readonly<Record<AccountType, string>>;
  readonly plan: Readonly<Record<Plan, string>>;
  readonly organizationRole: Readonly<Record<OrganizationRole, string>>;
  readonly consoleModule: Readonly<Record<ConsoleModule, string>>;
  readonly syncRunStatus: Readonly<Record<SyncRunStatus, string>>;
  readonly partitionKind: Readonly<Record<PartitionKind, string>>;
  readonly partitionStatus: Readonly<Record<PartitionStatus, string>>;
  readonly chatRole: Readonly<Record<ChatRole, string>>;
  readonly chunkSourceType: Readonly<Record<ChunkSourceType, string>>;
  readonly indexStatus: Readonly<Record<IndexStatus, string>>;
  readonly retrievalMode: Readonly<Record<RetrievalMode, string>>;
  readonly degree: Readonly<Record<Degree, string>>;
  readonly cefrLevel: Readonly<Record<CefrLevel, string>>;
  readonly languageProficiency: Readonly<Record<LanguageProficiency, string>>;
  readonly termKind: Readonly<Record<TermKind, string>>;
  readonly alertFrequency: Readonly<Record<AlertFrequency, string>>;
}

export const platformEnumsEn = {
  /** A language named in the interface language (the switcher uses native names instead). */
  locale: { uz: 'Uzbek', en: 'English', ru: 'Russian' },
  organizationStatus: {
    pending: 'Awaiting confirmation',
    confirmed: 'Confirmed',
    rejected: 'Not approved',
  },
  organizationKind: {
    firm: 'Consulting firm',
    contractor: 'Contractor or supplier',
    individual: 'Individual consultant',
  },
  accountType: { company: 'Company', expert: 'Expert' },
  plan: { trial: 'Trial', standard: 'Standard', enterprise: 'Enterprise' },
  organizationRole: { admin: 'Administrator', member: 'Member' },
  consoleModule: {
    dashboard: 'Dashboard',
    organizations: 'Organizations',
    experts: 'Experts',
    ingestion: 'Ingestion',
    documents: 'Documents',
    compliance: 'Compliance',
    review: 'Review queue',
    explorer: 'Explorer',
    notices: 'Notices',
    index: 'Search index',
    queues: 'Queues',
    system: 'System',
    audit: 'Audit log',
  },
  syncRunStatus: {
    running: 'Running',
    success: 'Succeeded',
    partial: 'Partly succeeded',
    failed: 'Failed',
  },
  partitionKind: {
    recent: 'Recent notices',
    country: 'By country',
    country_method: 'By country and method',
  },
  partitionStatus: {
    pending: 'Pending',
    running: 'Running',
    completed: 'Completed',
    subdivided: 'Split into smaller parts',
    failed: 'Failed',
    skipped: 'Skipped',
  },
  chatRole: { user: 'You', assistant: 'Pintell' },
  chunkSourceType: { notice: 'Notice text', document: 'Document', award: 'Contract award' },
  indexStatus: { indexed: 'Indexed', empty: 'Nothing to index', failed: 'Failed' },
  retrievalMode: {
    hybrid: 'Meaning and keyword search',
    dense: 'Meaning search only',
    lexical: 'Keyword search only',
  },
  degree: { bachelor: 'Bachelor’s', master: 'Master’s', phd: 'PhD' },
  cefrLevel: {
    A1: 'A1 — Beginner',
    A2: 'A2 — Elementary',
    B1: 'B1 — Intermediate',
    B2: 'B2 — Upper intermediate',
    C1: 'C1 — Advanced',
    C2: 'C2 — Proficient',
  },
  languageProficiency: {
    native: 'Native',
    professional: 'Professional',
    working: 'Working proficiency',
  },
  termKind: {
    job: 'Job',
    skill: 'Skill',
    language: 'Language',
    organization: 'Organization',
    region: 'Region',
    certificate: 'Certificate',
  },
  alertFrequency: {
    instant: 'As soon as they appear',
    daily: 'Daily digest',
    weekly: 'Weekly digest',
    off: 'Off',
  },
} as const satisfies PlatformEnumLabels;
