import { NOW } from '../../testing/console-fakes.js';
import type { AwardBidderRow, AwardRow, ExpertPositionRow, RunRow } from '../notice-records.js';
import type { ProjectRow, TeamLeadRow } from '../project-records.js';

/** Rows as the explorer record queries return them, for mapper and service tests. */

export function runRow(overrides: Partial<RunRow> = {}): RunRow {
  return {
    id: 'a0000000-0000-4000-8000-000000000001',
    layers: ['L1', 'L2', 'L3'],
    status: 'ok',
    model: 'claude-opus-5',
    promptVersion: 'v5',
    inputTokens: 42_000,
    outputTokens: 1_800,
    cacheReadTokens: 30_000,
    cacheWriteTokens: 0,
    costUsd: '0.123456',
    durationMs: 48_000,
    error: null,
    documentId: 'd0000000-0000-4000-8000-000000000001',
    ownerOrganizationId: null,
    requirements: 6,
    expertPositions: 3,
    createdAt: new Date('2026-09-20T10:00:00Z'),
    finishedAt: new Date('2026-09-20T10:00:48Z'),
    ...overrides,
  };
}

export function expertPositionRow(overrides: Partial<ExpertPositionRow> = {}): ExpertPositionRow {
  return {
    id: 'e0000000-0000-4000-8000-000000000001',
    title: 'Team Leader / Highway Engineer',
    roleSlug: 'team-leader',
    roleNameEn: 'Team leader',
    roleNameUz: 'Jamoa rahbari',
    roleNameRu: 'Руководитель группы',
    count: 1,
    isMandatory: true,
    layer: 'L3',
    grounding: 'verified',
    evidenceQuote: 'Team Leader / Highway Engineer (1)',
    sourceDocumentId: 'd0000000-0000-4000-8000-000000000001',
    ownerOrganizationId: null,
    runId: 'a0000000-0000-4000-8000-000000000001',
    createdAt: new Date('2026-09-20T10:00:48Z'),
    ...overrides,
  };
}

export function awardRow(overrides: Partial<AwardRow> = {}): AwardRow {
  return {
    awardDate: '2026-08-01',
    contractDuration: '18 months',
    currency: 'USD',
    bidOpeningPrice: '1250000.00',
    evaluatedPrice: '1200000.00',
    contractPrice: '1150000.00',
    supplierName: 'Acme Roads LLC',
    supplierCountry: 'Uzbekistan',
    supplierWebsite: 'https://acme-roads.example',
    supplierWebsiteSource: 'gemini',
    supplierWebsiteCheckedAt: NOW,
    isAnonymous: false,
    parserVersion: 4,
    parsedAt: NOW,
    ...overrides,
  };
}

export function bidderRow(overrides: Partial<AwardBidderRow> = {}): AwardBidderRow {
  return {
    role: 'awarded',
    position: 0,
    name: 'Acme Roads LLC',
    reference: '851176',
    address: 'Tashkent',
    country: 'Uzbekistan',
    price: '1150000.00',
    currency: 'USD',
    rejectionReason: null,
    jvMembers: [],
    ...overrides,
  };
}

export function projectRow(overrides: Partial<ProjectRow> = {}): ProjectRow {
  return {
    name: 'Road rehabilitation',
    country: 'Uzbekistan',
    status: 'Active',
    lendingInstrument: 'Investment Project Financing',
    implementingAgency: 'Ministry of Transport',
    teamLeadRaw: 'Jane Doe, John Roe',
    sectors: ['Roads', ' '],
    themes: [],
    totalAmountDisplay: '20,000,000',
    totalAmountUsd: '20000000.00',
    commitmentAmountUsd: null,
    boardApprovalDate: '2024-05-30',
    closingDate: '2029-12-31',
    esrsReportNo: null,
    esrsDate: null,
    esrsTitle: null,
    esrsPdfUrl: null,
    esrsPageUrl: null,
    documentsCount: 12,
    projectUrl: 'https://projects.worldbank.org/en/projects-operations/project-detail/P176543',
    fetchedAt: NOW,
    documentsFetchedAt: null,
    lastAttemptAt: NOW,
    lastError: null,
    errorCount: 0,
    nextRetryAt: null,
    ...overrides,
  };
}

export function teamLeadRow(overrides: Partial<TeamLeadRow> = {}): TeamLeadRow {
  return {
    slug: 'jane-doe',
    name: 'Jane Doe',
    title: 'Senior Transport Specialist',
    unit: 'Transport',
    dutyStation: 'Tashkent',
    email: 'jdoe@worldbank.org',
    emailSource: 'pattern',
    emailConfidence: 0.7,
    profileUrl: null,
    bankPageUrl: 'https://www.worldbank.org/en/about/people/j/jane-doe',
    bankPageCheckedAt: NOW,
    enrichedAt: NOW,
    ...overrides,
  };
}
