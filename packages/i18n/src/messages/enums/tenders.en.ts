import type {
  BidderRole,
  CategorySource,
  ConsultingAudience,
  ConsultingSubcategory,
  ContactTier,
  DeadlinePrecision,
  EmailSource,
  NoticeProvenance,
  NoticeSource,
  TenderCategory,
  TenderStage,
} from '@pintell/contracts';

interface TenderEnumLabels {
  readonly source: Readonly<Record<NoticeSource, string>>;
  readonly sourceShort: Readonly<Record<NoticeSource, string>>;
  readonly provenance: Readonly<Record<NoticeProvenance, string>>;
  readonly category: Readonly<Record<TenderCategory, string>>;
  readonly categoryShort: Readonly<Record<TenderCategory, string>>;
  readonly categorySource: Readonly<Record<CategorySource, string>>;
  readonly subcategory: Readonly<Record<ConsultingSubcategory, string>>;
  readonly subcategoryShort: Readonly<Record<ConsultingSubcategory, string>>;
  readonly audience: Readonly<Record<ConsultingAudience, string>>;
  readonly stage: Readonly<Record<TenderStage, string>>;
  readonly deadlinePrecision: Readonly<Record<DeadlinePrecision, string>>;
  readonly bidderRole: Readonly<Record<BidderRole, string>>;
  readonly emailSource: Readonly<Record<EmailSource, string>>;
  readonly contactTier: Readonly<Record<ContactTier, string>>;
}

export const tenderEnumsEn = {
  source: {
    worldbank: 'World Bank',
    adb: 'Asian Development Bank',
    ebrd: 'European Bank for Reconstruction and Development',
    aiib: 'Asian Infrastructure Investment Bank',
    ungm: 'United Nations Global Marketplace',
    isdb: 'Islamic Development Bank',
    afdb: 'African Development Bank',
    ec: 'European Commission (Funding & Tenders)',
    ted: 'Tenders Electronic Daily (EU)',
    iadb: 'Inter-American Development Bank',
    grantsgov: 'Grants.gov (US)',
    other: 'Other funder',
  },
  sourceShort: {
    worldbank: 'World Bank',
    adb: 'ADB',
    ebrd: 'EBRD',
    aiib: 'AIIB',
    ungm: 'UNGM',
    isdb: 'IsDB',
    afdb: 'AfDB',
    ec: 'EC',
    ted: 'TED',
    iadb: 'IDB',
    grantsgov: 'Grants.gov',
    other: 'Other',
  },
  provenance: { feed: 'Bank feed', manual: 'Added by a Pintell expert' },
  category: {
    construction: 'Construction & works',
    consulting: 'Consulting',
    supply: 'Supply of goods',
    services: 'Services',
    it: 'IT & digital',
    other: 'Other',
    unknown: 'Unclassified',
  },
  categoryShort: {
    construction: 'Construction',
    consulting: 'Consulting',
    supply: 'Supply',
    services: 'Services',
    it: 'IT',
    other: 'Other',
    unknown: 'Unclassified',
  },
  categorySource: {
    rules: 'Classified from the notice wording',
    ai: 'Classified by AI from the notice document',
    manual: 'Set manually by an operator',
    agent: 'Read and classified by an agent',
  },
  subcategory: {
    engineering: 'Engineering, design & supervision',
    audit: 'Audit & financial management',
    environment_social: 'Environmental & social',
    training: 'Training & capacity building',
    research: 'Studies, research & evaluation',
    it_advisory: 'IT & digital advisory',
    legal_procurement: 'Legal & procurement advisory',
    management: 'Project management support',
    other: 'Other consulting',
  },
  subcategoryShort: {
    engineering: 'Engineering',
    audit: 'Audit',
    environment_social: 'Environment',
    training: 'Training',
    research: 'Research',
    it_advisory: 'IT advisory',
    legal_procurement: 'Legal',
    management: 'Management',
    other: 'Other',
  },
  audience: { firm: 'Consulting firms', individual: 'Individual consultants' },
  stage: { open: 'Open', closed: 'Closed', awarded: 'Awarded', information: 'For information' },
  deadlinePrecision: {
    exact: 'Exact time from the notice',
    approximate_zone: 'Approximate: the country spans several time zones',
    end_of_day_utc: 'No time published: end of day assumed',
  },
  bidderRole: { awarded: 'Winner', evaluated: 'Evaluated', rejected: 'Rejected' },
  emailSource: {
    pattern: 'Unconfirmed — follows the Bank’s staff address pattern',
    verified: 'Published on a World Bank page',
  },
  contactTier: {
    notice: 'Published contact',
    body: 'Also named in the notice text',
    bank: 'The bank’s project team',
  },
} as const satisfies TenderEnumLabels;
