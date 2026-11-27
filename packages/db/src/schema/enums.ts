import {
  AI_CALL_STATUSES,
  AI_FEATURES,
  ALERT_FREQUENCIES,
  APPLIES_TO,
  ASSESSMENT_STATUSES,
  BUDGET_TYPES,
  BIDDER_ROLES,
  CATEGORY_SOURCES,
  CEFR_LEVELS,
  CHAT_ROLES,
  CHUNK_SOURCE_TYPES,
  CONSOLE_MODULES,
  CONSULTING_AUDIENCES,
  CONSULTING_SUBCATEGORIES,
  DEADLINE_PRECISIONS,
  DECLARATIONS,
  DEGREES,
  DOCUMENT_FORMATS,
  DOCUMENT_KINDS,
  DOCUMENT_ORIGINS,
  DOCUMENT_STATUSES,
  EMAIL_SOURCES,
  EXTRACTION_LAYERS,
  EXTRACTION_RUN_PURPOSES,
  EXTRACTION_RUN_STATUSES,
  GROUNDING_STATES,
  IMPORTANCE_LEVELS,
  INDEX_STATUSES,
  LANGUAGE_PROFICIENCIES,
  LOCALES,
  NOTICE_PROVENANCES,
  NOTICE_SOURCES,
  OPPORTUNITY_KINDS,
  ORGANIZATION_KINDS,
  ORGANIZATION_ROLES,
  ORGANIZATION_STATUSES,
  PARTITION_KINDS,
  PARTITION_STATUSES,
  PLANS,
  RETRIEVAL_MODES,
  REVIEW_STATUSES,
  SCAN_CHECKS,
  SECTORS,
  SYNC_RUN_STATUSES,
  TENDER_CATEGORIES,
  TERM_KINDS,
  TEXT_SOURCES,
  EVALUATION_PARTS,
  POSITION_ASSESSMENTS,
} from '@pintell/contracts';
import { pgEnum } from 'drizzle-orm/pg-core';

// Every enum is built from the tuple in @pintell/contracts, so the database,
// the API validators and both front ends share one list of values. Adding a
// value is `ALTER TYPE … ADD VALUE` (a generated migration); removing one needs
// a hand-written migration that rewrites the rows first.

// ai usage
export const aiFeatureEnum = pgEnum('ai_feature', AI_FEATURES);
export const aiCallStatusEnum = pgEnum('ai_call_status', AI_CALL_STATUSES);

// tenders
export const noticeSourceEnum = pgEnum('notice_source', NOTICE_SOURCES);
export const noticeProvenanceEnum = pgEnum('notice_provenance', NOTICE_PROVENANCES);
export const tenderCategoryEnum = pgEnum('tender_category', TENDER_CATEGORIES);
export const categorySourceEnum = pgEnum('category_source', CATEGORY_SOURCES);
export const consultingSubcategoryEnum = pgEnum('consulting_subcategory', CONSULTING_SUBCATEGORIES);
export const consultingAudienceEnum = pgEnum('consulting_audience', CONSULTING_AUDIENCES);
export const deadlinePrecisionEnum = pgEnum('deadline_precision', DEADLINE_PRECISIONS);
export const bidderRoleEnum = pgEnum('bidder_role', BIDDER_ROLES);
export const emailSourceEnum = pgEnum('email_source', EMAIL_SOURCES);
export const opportunityKindEnum = pgEnum('opportunity_kind', OPPORTUNITY_KINDS);
export const sectorEnum = pgEnum('sector', SECTORS);
export const budgetTypeEnum = pgEnum('budget_type', BUDGET_TYPES);
export const evaluationPartEnum = pgEnum('evaluation_part', EVALUATION_PARTS);
export const positionAssessmentEnum = pgEnum('position_assessment', POSITION_ASSESSMENTS);

// ingestion
export const syncRunStatusEnum = pgEnum('sync_run_status', SYNC_RUN_STATUSES);
export const partitionKindEnum = pgEnum('partition_kind', PARTITION_KINDS);
export const partitionStatusEnum = pgEnum('partition_status', PARTITION_STATUSES);

// documents
export const documentKindEnum = pgEnum('document_kind', DOCUMENT_KINDS);
export const documentOriginEnum = pgEnum('document_origin', DOCUMENT_ORIGINS);
export const documentStatusEnum = pgEnum('document_status', DOCUMENT_STATUSES);
export const documentFormatEnum = pgEnum('document_format', DOCUMENT_FORMATS);
export const documentTextSourceEnum = pgEnum('document_text_source', TEXT_SOURCES);
export const scanCheckEnum = pgEnum('scan_check', SCAN_CHECKS);

// compliance
export const extractionLayerEnum = pgEnum('extraction_layer', EXTRACTION_LAYERS);
export const extractionRunStatusEnum = pgEnum('extraction_run_status', EXTRACTION_RUN_STATUSES);
export const extractionRunPurposeEnum = pgEnum('extraction_run_purpose', EXTRACTION_RUN_PURPOSES);
export const importanceEnum = pgEnum('importance', IMPORTANCE_LEVELS);
export const groundingEnum = pgEnum('grounding', GROUNDING_STATES);
export const appliesToEnum = pgEnum('applies_to', APPLIES_TO);
export const reviewStatusEnum = pgEnum('review_status', REVIEW_STATUSES);
export const declarationEnum = pgEnum('declaration', DECLARATIONS);
export const assessmentStatusEnum = pgEnum('assessment_status', ASSESSMENT_STATUSES);

// retrieval & chat
export const chunkSourceTypeEnum = pgEnum('chunk_source_type', CHUNK_SOURCE_TYPES);
export const indexStatusEnum = pgEnum('index_status', INDEX_STATUSES);
export const retrievalModeEnum = pgEnum('retrieval_mode', RETRIEVAL_MODES);
export const chatRoleEnum = pgEnum('chat_role', CHAT_ROLES);

// accounts & platform
export const localeEnum = pgEnum('locale', LOCALES);
export const organizationStatusEnum = pgEnum('organization_status', ORGANIZATION_STATUSES);
export const organizationKindEnum = pgEnum('organization_kind', ORGANIZATION_KINDS);
export const organizationRoleEnum = pgEnum('organization_role', ORGANIZATION_ROLES);
export const planEnum = pgEnum('plan', PLANS);
export const consoleModuleEnum = pgEnum('console_module', CONSOLE_MODULES);
export const alertFrequencyEnum = pgEnum('alert_frequency', ALERT_FREQUENCIES);

// experts
export const termKindEnum = pgEnum('term_kind', TERM_KINDS);
export const degreeEnum = pgEnum('degree', DEGREES);
export const cefrLevelEnum = pgEnum('cefr_level', CEFR_LEVELS);
export const languageProficiencyEnum = pgEnum('language_proficiency', LANGUAGE_PROFICIENCIES);
