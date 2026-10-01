import { z } from 'zod';

/**
 * The universal opportunity model every bank adapter fills. Values are
 * Pintell's own vocabulary: an adapter maps its bank's labels onto them and
 * keeps the bank's wording beside the key, so nothing a bank said is lost.
 */

/**
 * Where an opportunity sits before a vendor can answer it: `current` is open
 * for submissions, `upcoming` is announced but not open yet (a procurement
 * plan line, a general notice), `potential` is inferred from a project that
 * will procure (pipeline forecasting).
 */
export const OPPORTUNITY_KINDS = ['current', 'upcoming', 'potential'] as const;
export const opportunityKindSchema = z.enum(OPPORTUNITY_KINDS);
export type OpportunityKind = z.infer<typeof opportunityKindSchema>;

/**
 * Pintell's sector taxonomy. Wide enough to take every bank's first-level
 * sectors without a catch-all: a bank label that fits none maps to no key
 * rather than to a misleading one.
 */
export const SECTORS = [
  'agriculture',
  'education',
  'energy',
  'environment',
  'finance',
  'health',
  'social_protection',
  'industry_trade',
  'ict',
  'public_administration',
  'transport',
  'water_urban',
  'multisector',
] as const;
export const sectorSchema = z.enum(SECTORS);
export type Sector = z.infer<typeof sectorSchema>;

/** Whether a stated budget is an estimate or a ceiling a proposal may not exceed. */
export const BUDGET_TYPES = ['estimated', 'maximum'] as const;
export const budgetTypeSchema = z.enum(BUDGET_TYPES);
export type BudgetType = z.infer<typeof budgetTypeSchema>;

/** Where an expert is recruited from, as banks split their personnel tables. */
export const EXPERT_ORIGINS = ['international', 'national'] as const;
export const expertOriginSchema = z.enum(EXPERT_ORIGINS);
export type ExpertOrigin = z.infer<typeof expertOriginSchema>;

/** The part of a technical evaluation a criterion belongs to. */
export const EVALUATION_PARTS = ['firm_experience', 'approach', 'personnel', 'other'] as const;
export const evaluationPartSchema = z.enum(EVALUATION_PARTS);
export type EvaluationPart = z.infer<typeof evaluationPartSchema>;

/** What an expert's CV is scored on, within the personnel part. */
export const PERSONNEL_ASPECTS = [
  'general_qualifications',
  'project_experience',
  'country_experience',
  'organization_experience',
] as const;
export const personnelAspectSchema = z.enum(PERSONNEL_ASPECTS);
export type PersonnelAspect = z.infer<typeof personnelAspectSchema>;

/**
 * Who stated a structured fact: the bank's own form (a data sheet, an
 * evaluation table) or the extraction pipeline reading documents. The form
 * wins wherever both exist.
 */
/**
 * How a key position is judged: its CV earns points (`scored`), or it only
 * has to meet its stated minimum (`pass_fail`).
 */
export const POSITION_ASSESSMENTS = ['scored', 'pass_fail'] as const;
export const positionAssessmentSchema = z.enum(POSITION_ASSESSMENTS);
export type PositionAssessment = z.infer<typeof positionAssessmentSchema>;

export const FACT_ORIGINS = ['source_form', 'extracted'] as const;
export const factOriginSchema = z.enum(FACT_ORIGINS);
export type FactOrigin = z.infer<typeof factOriginSchema>;
