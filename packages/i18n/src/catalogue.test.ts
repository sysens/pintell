import * as contracts from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { flatten } from './__fixtures__/flatten.js';
import { CANONICAL_MESSAGES, NAMESPACES } from './canonical.js';
import { getMessages, pickMessages } from './catalogues.js';
import { complianceEnumsEn } from './messages/enums/compliance.en.js';
import { decisionEnumsEn } from './messages/enums/decision.en.js';
import { opportunityEnumsEn } from './messages/enums/opportunity.en.js';
import { platformEnumsEn } from './messages/enums/platform.en.js';
import { productEnumsEn } from './messages/enums/product.en.js';
import { profileEnumsEn } from './messages/enums/profile.en.js';
import { radarFindingEnumsEn } from './messages/enums/radar-findings.en.js';
import { radarEnumsEn } from './messages/enums/radar.en.js';
import { tenderEnumsEn } from './messages/enums/tenders.en.js';
import { FIELD_ISSUE_CODES } from './messages/errors/en.js';

const TRANSLATED = ['uz', 'ru'] as const;

describe('catalogue structure', () => {
  it('lists every namespace in NAMESPACES', () => {
    expect([...NAMESPACES].sort()).toEqual(Object.keys(CANONICAL_MESSAGES).sort());
  });

  it.each(TRANSLATED)('%s has exactly the English keys in every namespace', (locale) => {
    const messages = getMessages(locale);
    for (const namespace of NAMESPACES) {
      const expected = [...flatten(CANONICAL_MESSAGES[namespace]).keys()].sort();
      const actual = [...flatten(messages[namespace]).keys()].sort();
      expect(actual, `${locale}.${namespace}`).toEqual(expected);
    }
  });

  it.each(['en', ...TRANSLATED] as const)('%s has no empty or padded messages', (locale) => {
    for (const [path, message] of flatten(getMessages(locale))) {
      expect(message.trim(), `${locale}: ${path}`).not.toBe('');
      expect(message, `${locale}: ${path}`).toBe(message.trim());
    }
  });

  it('keeps enum group names unique across the domain files', () => {
    const groups = [
      tenderEnumsEn,
      complianceEnumsEn,
      decisionEnumsEn,
      opportunityEnumsEn,
      platformEnumsEn,
      productEnumsEn,
      profileEnumsEn,
      radarEnumsEn,
      radarFindingEnumsEn,
    ].flatMap((part) => Object.keys(part));
    expect(new Set(groups).size).toBe(groups.length);
    expect(Object.keys(CANONICAL_MESSAGES.enums)).toHaveLength(groups.length);
  });

  it('picks namespaces for client providers', () => {
    const picked = pickMessages(getMessages('uz'), ['common', 'errors']);
    expect(Object.keys(picked).sort()).toEqual(['common', 'errors']);
    expect(picked.common).toBe(getMessages('uz').common);
  });
});

describe('errors namespace', () => {
  it.each(['en', ...TRANSLATED] as const)('%s has a message for every API error code', (locale) => {
    const codes = getMessages(locale).errors.code;
    for (const code of contracts.ERROR_CODES) {
      expect(codes[code], `${locale}: ${code}`).toBeTruthy();
    }
    expect(Object.keys(codes).sort()).toEqual([...contracts.ERROR_CODES].sort());
  });

  it('covers every field issue code', () => {
    expect(Object.keys(CANONICAL_MESSAGES.errors.field).sort()).toEqual(
      [...FIELD_ISSUE_CODES].sort(),
    );
    for (const code of [
      'required',
      'invalid_type',
      'too_small',
      'too_big',
      'invalid_format',
      'invalid_value',
    ]) {
      expect(FIELD_ISSUE_CODES).toContain(code);
    }
  });
});

/** Every enum group and the contracts values it must label, exactly. */
const ENUM_SOURCES: Readonly<Record<keyof typeof CANONICAL_MESSAGES.enums, readonly string[]>> = {
  source: contracts.NOTICE_SOURCES,
  sourceShort: contracts.NOTICE_SOURCES,
  provenance: contracts.NOTICE_PROVENANCES,
  category: contracts.TENDER_CATEGORIES,
  categoryShort: contracts.TENDER_CATEGORIES,
  categorySource: contracts.CATEGORY_SOURCES,
  subcategory: contracts.CONSULTING_SUBCATEGORIES,
  subcategoryShort: contracts.CONSULTING_SUBCATEGORIES,
  audience: contracts.CONSULTING_AUDIENCES,
  stage: contracts.TENDER_STAGES,
  deadlinePrecision: contracts.DEADLINE_PRECISIONS,
  bidderRole: contracts.BIDDER_ROLES,
  emailSource: contracts.EMAIL_SOURCES,
  contactTier: contracts.CONTACT_TIERS,
  documentKind: contracts.DOCUMENT_KINDS,
  documentOrigin: contracts.DOCUMENT_ORIGINS,
  documentStatus: contracts.DOCUMENT_STATUSES,
  documentFormat: contracts.DOCUMENT_FORMATS,
  noTextReason: contracts.NO_TEXT_REASONS,
  extractionLayer: contracts.EXTRACTION_LAYERS,
  extractionRunStatus: contracts.EXTRACTION_RUN_STATUSES,
  importance: contracts.IMPORTANCE_LEVELS,
  grounding: contracts.GROUNDING_STATES,
  verdict: contracts.VERDICTS,
  assessmentStatus: contracts.ASSESSMENT_STATUSES,
  appliesTo: contracts.APPLIES_TO,
  reviewStatus: contracts.REVIEW_STATUSES,
  declaration: contracts.DECLARATIONS,
  unknownReason: contracts.UNKNOWN_REASONS,
  requirementStanding: contracts.REQUIREMENT_STANDINGS,
  notApplicableReason: contracts.NOT_APPLICABLE_REASONS,
  comparisonOp: contracts.COMPARISON_OPS,
  profileFieldKind: contracts.PROFILE_FIELD_KINDS,
  requirementKey: contracts.CANONICAL_REQUIREMENT_KEYS,
  gateKind: contracts.GATE_KINDS,
  recommendation: contracts.RECOMMENDATIONS,
  requirementTier: contracts.REQUIREMENT_TIERS,
  ambiguityFlag: contracts.AMBIGUITY_FLAGS,
  jvEvaluation: contracts.JV_EVALUATIONS,
  radarCode: contracts.RADAR_CODES,
  radarCodeHint: contracts.RADAR_CODES,
  radarReason: contracts.RADAR_REASONS,
  radarSeverity: contracts.RADAR_SEVERITIES,
  radarConfidence: contracts.RADAR_CONFIDENCES,
  radarScope: contracts.RADAR_SCOPES,
  radarBasis: contracts.RADAR_BASES,
  radarEvidenceKind: contracts.RADAR_EVIDENCE_KINDS,
  radarFinding: contracts.RADAR_FINDING_KINDS,
  opportunityKind: contracts.OPPORTUNITY_KINDS,
  opportunityKindShort: contracts.OPPORTUNITY_KINDS,
  sector: contracts.SECTORS,
  budgetType: contracts.BUDGET_TYPES,
  expertOrigin: contracts.EXPERT_ORIGINS,
  evaluationPart: contracts.EVALUATION_PARTS,
  personnelAspect: contracts.PERSONNEL_ASPECTS,
  factOrigin: contracts.FACT_ORIGINS,
  tenderView: contracts.TENDER_VIEWS,
  positionAssessment: contracts.POSITION_ASSESSMENTS,
  locale: contracts.LOCALES,
  organizationStatus: contracts.ORGANIZATION_STATUSES,
  organizationKind: contracts.ORGANIZATION_KINDS,
  accountType: contracts.ACCOUNT_TYPES,
  plan: contracts.PLANS,
  organizationRole: contracts.ORGANIZATION_ROLES,
  consoleModule: contracts.CONSOLE_MODULES,
  syncRunStatus: contracts.SYNC_RUN_STATUSES,
  partitionKind: contracts.PARTITION_KINDS,
  partitionStatus: contracts.PARTITION_STATUSES,
  chatRole: contracts.CHAT_ROLES,
  chunkSourceType: contracts.CHUNK_SOURCE_TYPES,
  indexStatus: contracts.INDEX_STATUSES,
  retrievalMode: contracts.RETRIEVAL_MODES,
  degree: contracts.DEGREES,
  cefrLevel: contracts.CEFR_LEVELS,
  languageProficiency: contracts.LANGUAGE_PROFICIENCIES,
  termKind: contracts.TERM_KINDS,
  alertFrequency: contracts.ALERT_FREQUENCIES,
  contactPurpose: contracts.CONTACT_PURPOSES,
  contactOrigin: contracts.CONTACT_ORIGINS,
  torState: contracts.TOR_STATES,
  noticeLinkKind: contracts.NOTICE_LINK_KINDS,
  documentStage: contracts.DOCUMENT_STAGES,
  extractionState: contracts.EXTRACTION_STATES,
  requirementGroup: contracts.REQUIREMENT_GROUPS,
  matchDimension: contracts.MATCH_DIMENSIONS,
  matchReason: contracts.MATCH_REASON_CODES,
  citationSourceType: contracts.CITATION_SOURCE_TYPES,
  chatStage: contracts.CHAT_STAGES,
  retrievalDegradedReason: contracts.RETRIEVAL_DEGRADED_REASONS,
  notificationKind: contracts.NOTIFICATION_KINDS,
  enrichStep: contracts.ENRICH_STEPS,
  profileSection: contracts.PROFILE_SECTIONS,
  profilePriority: contracts.PROFILE_PRIORITIES,
  // One group per vocabulary; each group's codes are checked in profile-labels.test.ts.
  vocab: Object.keys(contracts.PROFILE_VOCABULARIES),
};

describe('enums namespace', () => {
  it.each(Object.entries(ENUM_SOURCES))('labels exactly the values of %s', (group, values) => {
    for (const locale of ['en', ...TRANSLATED] as const) {
      const labels = Object.entries(getMessages(locale).enums).find(
        ([name]) => name === group,
      )?.[1];
      expect(Object.keys(labels ?? {}).sort(), `${locale}.${group}`).toEqual([...values].sort());
    }
  });

  it('labels every canonical requirement key', () => {
    expect(Object.keys(CANONICAL_MESSAGES.enums.requirementKey)).toHaveLength(
      contracts.CANONICAL_REQUIREMENT_KEYS.length,
    );
  });
});

describe('decision card messages', () => {
  // Phrased in webCompliance rather than enums (they take a {detail}), so the
  // enum check above does not reach them; vitest does not type-check either.
  it('phrases every gate reason and every recommendation', () => {
    const { decision } = CANONICAL_MESSAGES.webCompliance;
    expect(Object.keys(decision.gateReason).sort()).toEqual([...contracts.GATE_REASONS].sort());
    expect(Object.keys(decision.advice).sort()).toEqual([...contracts.RECOMMENDATIONS].sort());
  });

  it('asks the buyer a question for every radar check', () => {
    const { question } = CANONICAL_MESSAGES.webCompliance.decision.radar;
    expect(Object.keys(question).sort()).toEqual([...contracts.RADAR_CODES].sort());
  });
});
