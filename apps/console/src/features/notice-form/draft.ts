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
  UploadKind,
} from '@pintell/contracts';

/**
 * The notice form's working copy. Text holds what the operator typed ('' when empty,
 * numbers as typed, dates as the date input's `YYYY-MM-DD`); a list of values is typed
 * one per line. The opportunity facts are kept flat beside the notice's own columns, so
 * one `patch` serves every section; `to-body.ts` nests them into the contract shape.
 */

/** A yes / no answer the source may not state; null is "not specified". */
export type TriState = 'yes' | 'no' | null;

export const APPLY_KINDS = ['none', 'portal', 'email'] as const;
export type ApplyKind = (typeof APPLY_KINDS)[number];

export interface DocumentLinkDraft {
  key: string;
  url: string;
  kind: DocumentKind;
  title: string;
}

export interface CostItemDraft {
  key: string;
  label: string;
  description: string;
  amount: string;
  competitive: TriState;
}

export interface CriterionDraft {
  key: string;
  label: string;
  part: EvaluationPart;
  group: string;
  maxPoints: string;
  weightPercent: string;
  passThreshold: string;
  evidenceRequired: string;
}

export interface PersonnelWeightDraft {
  key: string;
  origin: ExpertOrigin;
  aspect: PersonnelAspect;
  label: string;
  weightPercent: string;
}

export interface PositionDraft {
  key: string;
  title: string;
  count: string;
  personMonths: string;
  inputs: string;
  origin: ExpertOrigin | null;
  isTeamLeader: boolean;
  placeOfAssignment: string;
  minimumQualifications: string;
}

/** A file picked for upload; it is sent once the notice is saved. */
export interface PendingFile {
  key: string;
  file: File;
  kind: UploadKind;
}

export interface NoticeDraft {
  // Basics
  title: string;
  country: string;
  countries: string;
  source: NoticeSource;
  funderName: string;
  bankNoticeNumber: string;
  noticeType: string;
  noticeStatus: string;
  noticeLanguage: string;
  opportunityKind: OpportunityKind;
  category: TenderCategory;
  subcategory: ConsultingSubcategory | null;
  consultingAudience: ConsultingAudience | null;
  procurementGroup: string;
  procurementMethodCode: string;
  procurementMethodName: string;
  sectors: Sector[];
  sectorLabels: string;
  // Dates and deadline
  noticeDate: string;
  submissionDate: string;
  deadlineDate: string;
  deadlineTime: string;
  deadlineTimeZone: string;
  // Budget
  estimatedValue: string;
  currency: string;
  budgetType: BudgetType | null;
  costCurrency: string;
  costItems: CostItemDraft[];
  competitiveSubtotal: string;
  nonCompetitiveSubtotal: string;
  costTotal: string;
  costBudgetType: BudgetType | null;
  // Project
  projectId: string;
  projectName: string;
  bidReference: string;
  // Contracting authority and contact
  contactName: string;
  contactOrganization: string;
  contactAddress: string;
  contactCity: string;
  contactCountry: string;
  contactPhone: string;
  contactEmail: string;
  contactWebUrl: string;
  // Description and ToR summary
  bodyHtml: string | null;
  termsObjective: string;
  termsScope: string;
  termsOutputs: string;
  termsExpertise: string;
  termsKeywords: string;
  // Submission terms, contact person and apply channel
  submissionFormat: string;
  submissionLanguage: string;
  clarificationDeadline: string;
  proposalValidity: string;
  personName: string;
  personRole: string;
  personOrganization: string;
  personAddress: string;
  personPhones: string;
  personEmails: string;
  personCcEmails: string;
  applyKind: ApplyKind;
  applyUrl: string;
  applyDeepLink: boolean;
  applyReference: string;
  applyEmail: string;
  // Evaluation
  criteria: CriterionDraft[];
  totalPoints: string;
  passThreshold: string;
  personnelWeights: PersonnelWeightDraft[];
  // Key experts
  positions: PositionDraft[];
  // Participation and contract
  engagementMonths: string;
  contractType: string;
  openToNonMembers: TriState;
  personnelCountries: string;
  nationalCountries: string;
  // Documents to link
  documentLinks: DocumentLinkDraft[];
}

/** Repeatable rows, each with the contract path its problems are reported under. */
export const ROW_SECTIONS = {
  documentLinks: ['documentLinks'],
  costItems: ['opportunity', 'costEstimate', 'items'],
  criteria: ['opportunity', 'evaluation', 'criteria'],
  personnelWeights: ['opportunity', 'evaluation', 'personnelWeights'],
  positions: ['opportunity', 'positions'],
} as const;
export type RowSection = keyof typeof ROW_SECTIONS;
export const ROW_SECTION_NAMES = [
  'documentLinks',
  'costItems',
  'criteria',
  'personnelWeights',
  'positions',
] as const satisfies readonly RowSection[];

/** The draft fields that hold free text (not a vocabulary value), for controls bound by name. */
export type DraftTextKey = {
  [K in keyof NoticeDraft]: [NoticeDraft[K]] extends [string]
    ? string extends NoticeDraft[K]
      ? K
      : never
    : never;
}[keyof NoticeDraft];
