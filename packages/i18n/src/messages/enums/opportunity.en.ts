import type {
  BudgetType,
  EvaluationPart,
  ExpertOrigin,
  FactOrigin,
  OpportunityKind,
  PersonnelAspect,
  PositionAssessment,
  Sector,
  TenderView,
} from '@pintell/contracts';

interface OpportunityEnumLabels {
  readonly opportunityKind: Readonly<Record<OpportunityKind, string>>;
  readonly opportunityKindShort: Readonly<Record<OpportunityKind, string>>;
  readonly sector: Readonly<Record<Sector, string>>;
  readonly budgetType: Readonly<Record<BudgetType, string>>;
  readonly expertOrigin: Readonly<Record<ExpertOrigin, string>>;
  readonly evaluationPart: Readonly<Record<EvaluationPart, string>>;
  readonly personnelAspect: Readonly<Record<PersonnelAspect, string>>;
  readonly factOrigin: Readonly<Record<FactOrigin, string>>;
  readonly tenderView: Readonly<Record<TenderView, string>>;
  readonly positionAssessment: Readonly<Record<PositionAssessment, string>>;
}

export const opportunityEnumsEn = {
  opportunityKind: {
    current: 'Open for submissions',
    upcoming: 'Announced, not open yet',
    potential: 'Expected from a project pipeline',
  },
  opportunityKindShort: {
    current: 'Open',
    upcoming: 'Announced',
    potential: 'Pipeline',
  },
  sector: {
    agriculture: 'Agriculture and natural resources',
    education: 'Education',
    energy: 'Energy',
    environment: 'Environment and climate',
    finance: 'Finance',
    health: 'Health',
    social_protection: 'Social protection',
    industry_trade: 'Industry and trade',
    ict: 'Information and communication technology',
    public_administration: 'Public sector management',
    transport: 'Transport',
    water_urban: 'Water and urban services',
    multisector: 'Multisector',
  },
  budgetType: { estimated: 'Estimated budget', maximum: 'Maximum budget (ceiling)' },
  expertOrigin: { international: 'International', national: 'National' },
  evaluationPart: {
    firm_experience: 'Firm qualifications and experience',
    approach: 'Approach and methodology',
    personnel: 'Personnel',
    other: 'Other',
  },
  personnelAspect: {
    general_qualifications: 'General qualifications',
    project_experience: 'Project-related experience',
    country_experience: 'Country or regional experience',
    organization_experience: 'Experience with international firms or organizations',
  },
  factOrigin: {
    source_form: 'From the bank’s own form',
    extracted: 'Extracted from the documents',
  },
  tenderView: {
    forecasting: 'Forecasting',
    job_board: 'Job board',
  },
  positionAssessment: {
    scored: 'Scored',
    pass_fail: 'Pass or fail',
  },
} as const satisfies OpportunityEnumLabels;
