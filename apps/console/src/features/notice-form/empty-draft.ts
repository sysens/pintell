import { nextRowKey } from '@/features/expert-form/draft';

import type {
  CostItemDraft,
  CriterionDraft,
  DocumentLinkDraft,
  DraftTextKey,
  NoticeDraft,
  PersonnelWeightDraft,
  PositionDraft,
} from './draft';

// Row keys come from the expert form's sequence: one counter keeps every row key unique.

export function newDocumentLink(): DocumentLinkDraft {
  return { key: nextRowKey(), url: '', kind: 'other', title: '' };
}

export function newCostItem(): CostItemDraft {
  return { key: nextRowKey(), label: '', description: '', amount: '', competitive: null };
}

export function newCriterion(): CriterionDraft {
  return {
    key: nextRowKey(),
    label: '',
    part: 'other',
    group: '',
    maxPoints: '',
    weightPercent: '',
    passThreshold: '',
    evidenceRequired: '',
  };
}

export function newPersonnelWeight(): PersonnelWeightDraft {
  return {
    key: nextRowKey(),
    origin: 'international',
    aspect: 'general_qualifications',
    label: '',
    weightPercent: '',
  };
}

export function newPosition(): PositionDraft {
  return {
    key: nextRowKey(),
    title: '',
    count: '1',
    personMonths: '',
    inputs: '',
    origin: null,
    isTeamLeader: false,
    placeOfAssignment: '',
    minimumQualifications: '',
  };
}

const EMPTY_TEXT: Record<DraftTextKey, string> = {
  title: '',
  country: '',
  countries: '',
  funderName: '',
  bankNoticeNumber: '',
  noticeType: '',
  noticeStatus: '',
  noticeLanguage: '',
  procurementGroup: '',
  procurementMethodCode: '',
  procurementMethodName: '',
  sectorLabels: '',
  noticeDate: '',
  submissionDate: '',
  deadlineDate: '',
  deadlineTime: '',
  deadlineTimeZone: '',
  estimatedValue: '',
  currency: '',
  costCurrency: '',
  competitiveSubtotal: '',
  nonCompetitiveSubtotal: '',
  costTotal: '',
  projectId: '',
  projectName: '',
  bidReference: '',
  contactName: '',
  contactOrganization: '',
  contactAddress: '',
  contactCity: '',
  contactCountry: '',
  contactPhone: '',
  contactEmail: '',
  contactWebUrl: '',
  termsObjective: '',
  termsScope: '',
  termsOutputs: '',
  termsExpertise: '',
  termsKeywords: '',
  submissionFormat: '',
  submissionLanguage: '',
  clarificationDeadline: '',
  proposalValidity: '',
  personName: '',
  personRole: '',
  personOrganization: '',
  personAddress: '',
  personPhones: '',
  personEmails: '',
  personCcEmails: '',
  applyUrl: '',
  applyReference: '',
  applyEmail: '',
  totalPoints: '',
  passThreshold: '',
  engagementMonths: '',
  contractType: '',
  personnelCountries: '',
  nationalCountries: '',
};

/** A blank form: the contract's defaults for the choices, every text empty. */
export function emptyDraft(): NoticeDraft {
  return {
    ...EMPTY_TEXT,
    source: 'other',
    opportunityKind: 'current',
    category: 'unknown',
    subcategory: null,
    consultingAudience: null,
    sectors: [],
    budgetType: null,
    costItems: [],
    costBudgetType: null,
    bodyHtml: null,
    applyKind: 'none',
    applyDeepLink: false,
    criteria: [],
    personnelWeights: [],
    positions: [],
    openToNonMembers: null,
    documentLinks: [],
  };
}
