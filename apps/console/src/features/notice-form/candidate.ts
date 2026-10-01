import type {
  BudgetType,
  ConsultingAudience,
  ConsultingSubcategory,
  DocumentKind,
  EvaluationPart,
  ExpertOrigin,
  NoticeSource,
  OpportunityKind,
  PersonnelAspect,
  Sector,
  TenderCategory,
} from '@pintell/contracts';

/**
 * The request body before the contract has checked it: the shape of
 * `manualNoticeInputSchema`, except that a required value may still be missing (null) and
 * numbers that could not be read are null (their keys are reported apart).
 */
export interface NoticeBodyCandidate {
  title: string;
  country: string;
  countries: string[];
  source: NoticeSource;
  funderName: string | null;
  bankNoticeNumber: string | null;
  noticeType: string | null;
  noticeStatus: string | null;
  noticeLanguage: string | null;
  opportunityKind: OpportunityKind;
  category: TenderCategory;
  subcategory: ConsultingSubcategory | null;
  consultingAudience: ConsultingAudience | null;
  procurementGroup: string | null;
  procurementMethodCode: string | null;
  procurementMethodName: string | null;
  sectors: Sector[];
  sectorLabels: string[];
  noticeDate: string | null;
  submissionDate: string | null;
  deadlineDate: string | null;
  deadlineTime: string | null;
  deadlineTimeZone: string | null;
  estimatedValue: number | null;
  currency: string | null;
  budgetType: BudgetType | null;
  projectId: string | null;
  projectName: string | null;
  bidReference: string | null;
  contactName: string | null;
  contactOrganization: string | null;
  contactAddress: string | null;
  contactCity: string | null;
  contactCountry: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  contactWebUrl: string | null;
  bodyHtml: string | null;
  opportunity: OpportunityCandidate | null;
  documentLinks: { url: string | null; kind: DocumentKind; title: string | null }[];
}

/** The opportunity facts before the contract has checked them (`opportunityDetailsSchema`). */
export interface OpportunityCandidate {
  submission: {
    contact: {
      name: string | null;
      role: string | null;
      organization: string | null;
      address: string | null;
      phones: string[];
      emails: string[];
      ccEmails: string[];
    } | null;
    format: string | null;
    language: string | null;
    clarificationDeadline: string | null;
    proposalValidity: string | null;
  };
  costEstimate: {
    currency: string | null;
    items: {
      label: string | null;
      description: string | null;
      amount: number | null;
      competitive: boolean | null;
    }[];
    competitiveSubtotal: number | null;
    nonCompetitiveSubtotal: number | null;
    total: number | null;
    budgetType: BudgetType | null;
  } | null;
  evaluation: {
    criteria: {
      label: string | null;
      part: EvaluationPart;
      group: string | null;
      maxPoints: number | null;
      weightPercent: number | null;
      passThreshold: number | null;
      evidenceRequired: string | null;
    }[];
    totalPoints: number | null;
    passThreshold: number | null;
    personnelWeights: {
      origin: ExpertOrigin;
      aspect: PersonnelAspect;
      label: string | null;
      weightPercent: number | null;
    }[];
  } | null;
  positions: {
    title: string | null;
    count: number | null;
    personMonths: number | null;
    inputs: string | null;
    origin: ExpertOrigin | null;
    isTeamLeader: boolean;
    placeOfAssignment: string | null;
    minimumQualifications: string | null;
  }[];
  applyChannel:
    | { kind: 'none' }
    | { kind: 'portal'; url: string | null; deepLink: boolean; reference: string | null }
    | { kind: 'email'; email: string | null };
  engagementMonths: number | null;
  contractType: string | null;
  eligibility: {
    openToNonMemberCountries: boolean | null;
    personnelCountries: string | null;
    nationalCountries: string[];
  };
  terms: {
    expertise: string[];
    keywords: string[];
    objective: string | null;
    scope: string | null;
    outputs: string | null;
  } | null;
}
