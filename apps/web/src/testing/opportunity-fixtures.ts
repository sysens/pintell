import type {
  OpportunityDetails,
  RequirementGroup,
  RequirementRow,
  RequirementSection,
  TenderFull,
  TenderRequirements,
} from '@pintell/contracts';

/**
 * An ADB consulting opportunity as the bank's CSRN form states it
 * (ADB-CSRN-122858, trimmed): the shape the opportunity page is built from.
 */
export const ADB_OPPORTUNITY: OpportunityDetails = {
  submission: {
    contact: {
      name: 'Md. Sohel Rana',
      role: 'Associate Water Resources Officer',
      organization: 'Asian Development Bank',
      address: null,
      phones: [],
      emails: ['mrana@adb.org'],
      ccEmails: [],
    },
    format: null,
    language: null,
    clarificationDeadline: '2026-09-29',
    proposalValidity: '2027-01-07',
  },
  costEstimate: {
    currency: 'USD',
    items: [
      {
        label: 'Remuneration and Other Expenses',
        description: 'All activities and inputs in the TOR.',
        amount: 177_600,
        competitive: true,
      },
      { label: 'Provisional Sums', description: null, amount: 132_820, competitive: false },
      { label: 'Contingency', description: null, amount: 10_000, competitive: false },
    ],
    competitiveSubtotal: 177_600,
    nonCompetitiveSubtotal: 142_820,
    total: 320_420,
    budgetType: 'maximum',
  },
  evaluation: {
    criteria: [
      {
        label: 'Qualifications and Experience of the Consultant',
        part: 'firm_experience',
        group: null,
        maxPoints: 100,
        weightPercent: 10,
        passThreshold: null,
        evidenceRequired: null,
      },
      {
        label: 'Approach and Methodology',
        part: 'approach',
        group: null,
        maxPoints: 200,
        weightPercent: 20,
        passThreshold: null,
        evidenceRequired: null,
      },
      {
        label: 'Personnel (as listed in TOR)',
        part: 'personnel',
        group: null,
        maxPoints: 700,
        weightPercent: 70,
        passThreshold: null,
        evidenceRequired: null,
      },
      {
        label: 'National Consultants',
        part: 'personnel',
        group: 'Personnel (as listed in TOR)',
        maxPoints: 700,
        weightPercent: 70,
        passThreshold: null,
        evidenceRequired: null,
      },
      {
        label: 'Team Leader/Economist',
        part: 'personnel',
        group: 'National Consultants',
        maxPoints: 150,
        weightPercent: 15,
        passThreshold: null,
        evidenceRequired: null,
      },
    ],
    totalPoints: 1000,
    passThreshold: 750,
    personnelWeights: [
      {
        origin: 'international',
        aspect: 'general_qualifications',
        label: 'General Qualifications',
        weightPercent: 15,
      },
      {
        origin: 'national',
        aspect: 'general_qualifications',
        label: 'General Qualifications',
        weightPercent: 15,
      },
      {
        origin: 'national',
        aspect: 'organization_experience',
        label: 'International Firm or Organization Experience',
        weightPercent: 15,
      },
    ],
  },
  positions: [
    {
      title: 'Team Leader/Economist',
      count: 1,
      personMonths: 6,
      inputs: null,
      origin: 'national',
      isTeamLeader: true,
      placeOfAssignment: 'Dhaka, Bangladesh',
      minimumQualifications: null,
    },
    {
      title: 'Procurement Expert',
      count: 1,
      personMonths: 2.5,
      inputs: null,
      origin: 'national',
      isTeamLeader: false,
      placeOfAssignment: 'Dhaka, Bangladesh',
      minimumQualifications: 'A degree in engineering or business.',
    },
  ],
  applyChannel: {
    kind: 'portal',
    url: 'https://selfservice.adb.org/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE',
    deepLink: false,
    reference: 'TA-10458 BAN: Rural Development Capacity Support',
  },
  engagementMonths: 12,
  contractType: 'Lump sum',
  eligibility: {
    openToNonMemberCountries: false,
    personnelCountries: 'Any country, subject to United Nations eligibility restrictions',
    nationalCountries: [],
  },
  terms: {
    expertise: ['Rural development capacity support'],
    keywords: [],
    objective: 'Identify sustainable development projects for the Chittagong Hill Tracts.',
    scope: null,
    outputs: 'Inception Report\nFinal Report',
  },
};

/** A member's view of an ADB tender, with every block's data; override what a test is about. */
export function adbTender(overrides: Partial<TenderFull> = {}): TenderFull {
  return {
    id: 'ADB-CSRN-122858',
    source: 'adb',
    funderName: null,
    provenance: 'feed',
    noticeType: 'Request for Expression of Interest',
    stage: 'open',
    kind: 'current',
    title: 'TA-10458 BAN: Rural Development Capacity Support',
    countries: ['Bangladesh'],
    projectId: null,
    projectName: null,
    referenceNo: null,
    procurementMethodCode: 'SCQS',
    procurementMethodName: null,
    category: 'consulting',
    subcategory: 'training',
    audience: 'firm',
    sectors: ['agriculture', 'water_urban'],
    publishedOn: '2026-09-11',
    regionLabel: null,
    plannedOpeningOn: null,
    deadline: {
      at: '2099-10-09T17:59:00Z',
      date: '2099-10-09',
      localTime: '23:59',
      timezone: 'Asia/Manila',
      precision: 'exact',
    },
    projectAmount: null,
    budget: { amount: 320_420, currency: 'USD', type: 'maximum' },
    hasDocuments: false,
    sourceUrl: 'https://selfservice.adb.org/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE',
    noticeLanguage: null,
    excerpt: 'The Asian Development Bank is hiring a consulting firm.',
    updatedAt: '2026-09-24T10:00:00.000Z',
    lastSyncedAt: '2026-09-24T10:00:00.000Z',
    access: 'full',
    bodyHtml: '<p>Consultancy services for rural development capacity support.</p>',
    classification: { source: null, confidence: null, rationale: null, updatedAt: null },
    contacts: [],
    tor: { state: 'none' },
    sectorLabels: ['Agriculture, natural resources and rural development'],
    opportunity: ADB_OPPORTUNITY,
    project: null,
    award: null,
    documents: {
      projectDocuments: 0,
      mirrored: 0,
      readable: 0,
      uploadedByOrganization: 0,
      canExtract: false,
    },
    compliance: { state: 'done', requirements: 0, expertPositions: 0 },
    ...overrides,
  };
}

/** One verified requirement read from the notice or the ToR. */
export function requirementRow(
  id: string,
  section: RequirementSection,
  label: string,
): RequirementRow {
  return {
    id,
    key: 'similar_contracts_count',
    labels: { uz: label, en: label, ru: label },
    description: `${label}: at least 2.`,
    expression: { kind: 'exists', entity: 'contracts', label },
    importance: 'high',
    isMandatory: true,
    appliesTo: 'single',
    layer: 'L2',
    grounding: 'verified',
    evidenceQuote: `${label} — quoted from the source.`,
    sourceDocumentId: section === 'tor' ? 'doc-tor' : null,
    section,
    confidence: 0.9,
    reviewStatus: 'approved',
    isPrivate: false,
  };
}

/** The requirements response for rows filed in one group. */
export function requirementsOf(
  rows: RequirementRow[],
  torSource: TenderRequirements['torSource'],
  group: RequirementGroup = 'experience',
): TenderRequirements {
  return {
    noticeId: 'ADB-CSRN-122858',
    extraction: { state: 'done', layers: ['L2'], lastRunAt: null },
    groups: rows.length === 0 ? [] : [{ group, requirements: rows }],
    excluded: { notFound: 0, superseded: 0, rejected: 0, valueMismatch: 0 },
    canExtract: true,
    torSource,
    rfpInTor: false,
  };
}
