import type { DocumentRow } from '../content/document-rows.js';
import type { NoticeRow } from '../content/notice-rows.js';
import type { RequirementRow } from '../review/requirement-rows.js';
import { NOW } from './console-fakes.js';

/** Rows as the console content repositories return them, for service tests. */

export function noticeRow(overrides: Partial<NoticeRow> = {}): NoticeRow {
  return {
    id: 'OP00312345',
    source: 'worldbank',
    funderName: null,
    provenance: 'feed',
    noticeType: 'Invitation for Bids',
    noticeStatus: 'Published',
    deadlineAt: new Date('2026-10-01T12:00:00Z'),
    country: 'Uzbekistan',
    countries: ['Uzbekistan'],
    projectId: 'P176543',
    bidReference: 'UZ-MOF-123',
    title: 'Supervision consultant',
    noticeDate: '2026-09-01',
    deadlineDate: '2026-10-01',
    procurementMethodCode: 'QCBS',
    category: 'consulting',
    sanitizedChars: 1200,
    rawChars: 1500,
    lastSyncedAt: NOW,
    updatedAt: NOW,
    adbProjectUrl: null,
    sourceUrl: null,

    ...overrides,
  };
}

export function documentRow(overrides: Partial<DocumentRow> = {}): DocumentRow {
  return {
    id: 'd0000000-0000-4000-8000-000000000001',
    url: 'https://documents.worldbank.org/tor.pdf',
    filename: 'tor.pdf',
    kind: 'tor',
    status: 'fetched',
    origin: 'mirrored',
    ownerOrganizationId: null,
    contentType: 'application/pdf',
    format: 'pdf',
    sizeBytes: 120_000,
    textChars: 40_000,
    pageCount: 12,
    hasTextLayer: true,
    httpStatus: 200,
    lastError: null,
    attempts: 1,
    fetchedAt: NOW,
    createdAt: NOW,
    noticeIds: ['OP00312345'],
    projectIds: ['P176543'],
    linkContext: 'Terms of Reference',
    requirements: 2,
    ...overrides,
  };
}

export function requirementRow(overrides: Partial<RequirementRow> = {}): RequirementRow {
  return {
    id: 'r0000000-0000-4000-8000-000000000001',
    noticeId: 'OP00312345',
    noticeTitle: 'Supervision consultant',
    noticeCountry: 'Uzbekistan',
    noticeDeadlineDate: '2026-10-01',
    layer: 'L3',
    key: 'annual_turnover_avg',
    label: 'Average annual turnover',
    labelUz: 'O‘rtacha yillik aylanma',
    labelRu: 'Среднегодовой оборот',
    expression: {
      kind: 'scalar',
      key: 'annual_turnover_avg',
      op: '>=',
      value: { amount: 5_000_000, currency: 'USD' },
    },
    appliesTo: 'single',
    isMandatory: true,
    importance: 'high',
    grounding: 'verified',
    reviewStatus: 'not_required',
    confidence: 0.92,
    evidenceQuote: 'average annual turnover of USD 5 million',
    sourceDocumentId: 'd0000000-0000-4000-8000-000000000001',
    ownerOrganizationId: null,
    runId: null,
    createdAt: new Date('2026-09-20T00:00:00Z'),
    reviewedAt: null,
    reviewNote: null,
    reviewerId: null,
    reviewerName: null,
    ...overrides,
  };
}
