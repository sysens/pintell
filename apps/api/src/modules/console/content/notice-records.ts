import type {
  BidderRole,
  ConsoleAwardBidder,
  ConsoleExpertPosition,
  ConsoleExtractionRun,
  ConsoleNoticeAward,
  ExtractionLayer,
  ExtractionRunStatus,
  Grounding,
} from '@pintell/contracts';
import { qualified } from '@pintell/db';
import {
  awardBidders,
  contractAwards,
  expertPositions,
  expertTypes,
  extractionRuns,
  requirements,
} from '@pintell/db/schema';
import { sql } from 'drizzle-orm';

import { numericOrNull, numericValue, safeHttpUrl } from '../shared/sql.js';

/*
 * What extraction and the award parser stored about one notice, as the
 * explorer shows it read-only (legacy admin ExtractionRun, TenderExpertPosition
 * and ContractAward). Rows belong to the run or parse that wrote them; nothing
 * here is editable, because an edit would break the link to that run.
 */

const perRun = (table: typeof requirements | typeof expertPositions) =>
  sql<number>`(select count(*) from ${table} where ${table.runId} = ${qualified(extractionRuns.id)})`.mapWith(
    Number,
  );

/** Columns `toConsoleExtractionRun` reads; outputs are counted by the run's own id. */
export const runColumns = {
  id: extractionRuns.id,
  layers: extractionRuns.layers,
  status: extractionRuns.status,
  model: extractionRuns.model,
  promptVersion: extractionRuns.promptVersion,
  inputTokens: extractionRuns.inputTokens,
  outputTokens: extractionRuns.outputTokens,
  cacheReadTokens: extractionRuns.cacheReadTokens,
  cacheWriteTokens: extractionRuns.cacheWriteTokens,
  costUsd: extractionRuns.costUsd,
  durationMs: extractionRuns.durationMs,
  error: extractionRuns.error,
  documentId: extractionRuns.documentId,
  ownerOrganizationId: extractionRuns.ownerOrganizationId,
  requirements: perRun(requirements),
  expertPositions: perRun(expertPositions),
  createdAt: extractionRuns.createdAt,
  finishedAt: extractionRuns.finishedAt,
};

export interface RunRow {
  readonly id: string;
  readonly layers: ExtractionLayer[];
  readonly status: ExtractionRunStatus;
  readonly model: string | null;
  readonly promptVersion: string | null;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
  /** `numeric(12,6)`, sent by the driver as text. */
  readonly costUsd: string;
  readonly durationMs: number | null;
  readonly error: string | null;
  readonly documentId: string | null;
  readonly ownerOrganizationId: string | null;
  readonly requirements: number;
  readonly expertPositions: number;
  readonly createdAt: Date;
  readonly finishedAt: Date | null;
}

const nonNegative = (value: number): number => Math.max(0, value);

export function toConsoleExtractionRun(row: RunRow): ConsoleExtractionRun {
  return {
    id: row.id,
    layers: row.layers,
    status: row.status,
    model: row.model,
    promptVersion: row.promptVersion,
    inputTokens: nonNegative(row.inputTokens),
    outputTokens: nonNegative(row.outputTokens),
    cacheReadTokens: nonNegative(row.cacheReadTokens),
    cacheWriteTokens: nonNegative(row.cacheWriteTokens),
    costUsd: nonNegative(numericValue(row.costUsd)),
    durationMs: row.durationMs === null ? null : nonNegative(row.durationMs),
    error: row.error,
    documentId: row.documentId,
    ownerOrganizationId: row.ownerOrganizationId,
    requirements: row.requirements,
    expertPositions: row.expertPositions,
    startedAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}

/** Columns `toConsoleExpertPosition` reads, with the directory role's names when filed. */
export const expertPositionColumns = {
  id: expertPositions.id,
  title: expertPositions.title,
  roleSlug: expertPositions.roleSlug,
  roleNameEn: expertTypes.nameEn,
  roleNameUz: expertTypes.nameUz,
  roleNameRu: expertTypes.nameRu,
  count: expertPositions.count,
  isMandatory: expertPositions.isMandatory,
  layer: expertPositions.layer,
  grounding: expertPositions.grounding,
  evidenceQuote: expertPositions.evidenceQuote,
  sourceDocumentId: expertPositions.sourceDocumentId,
  ownerOrganizationId: expertPositions.ownerOrganizationId,
  runId: expertPositions.runId,
  createdAt: expertPositions.createdAt,
};

export interface ExpertPositionRow {
  readonly id: string;
  readonly title: string;
  readonly roleSlug: string | null;
  readonly roleNameEn: string | null;
  readonly roleNameUz: string | null;
  readonly roleNameRu: string | null;
  readonly count: number;
  readonly isMandatory: boolean;
  readonly layer: ExtractionLayer;
  readonly grounding: Grounding;
  readonly evidenceQuote: string;
  readonly sourceDocumentId: string | null;
  readonly ownerOrganizationId: string | null;
  readonly runId: string | null;
  readonly createdAt: Date;
}

function roleOf(row: ExpertPositionRow): ConsoleExpertPosition['role'] {
  if (
    row.roleSlug === null ||
    row.roleNameEn === null ||
    row.roleNameUz === null ||
    row.roleNameRu === null
  ) {
    return null;
  }
  return {
    slug: row.roleSlug,
    names: { en: row.roleNameEn, uz: row.roleNameUz, ru: row.roleNameRu },
  };
}

export function toConsoleExpertPosition(row: ExpertPositionRow): ConsoleExpertPosition {
  return {
    id: row.id,
    title: row.title,
    role: roleOf(row),
    count: Math.max(1, row.count),
    isMandatory: row.isMandatory,
    layer: row.layer,
    grounding: row.grounding,
    evidenceQuote: row.evidenceQuote,
    sourceDocumentId: row.sourceDocumentId,
    ownerOrganizationId: row.ownerOrganizationId,
    runId: row.runId,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Columns `toConsoleNoticeAward` reads from `contract_awards`. */
export const awardColumns = {
  awardDate: contractAwards.awardDate,
  contractDuration: contractAwards.contractDuration,
  currency: contractAwards.currency,
  bidOpeningPrice: contractAwards.bidOpeningPrice,
  evaluatedPrice: contractAwards.evaluatedPrice,
  contractPrice: contractAwards.contractPrice,
  supplierName: contractAwards.supplierName,
  supplierCountry: contractAwards.supplierCountry,
  supplierWebsite: contractAwards.supplierWebsite,
  supplierWebsiteSource: contractAwards.supplierWebsiteSource,
  supplierWebsiteCheckedAt: contractAwards.supplierWebsiteCheckedAt,
  isAnonymous: contractAwards.isAnonymous,
  parserVersion: contractAwards.parserVersion,
  parsedAt: contractAwards.parsedAt,
};

export interface AwardRow {
  readonly awardDate: string | null;
  readonly contractDuration: string | null;
  readonly currency: string | null;
  readonly bidOpeningPrice: string | null;
  readonly evaluatedPrice: string | null;
  readonly contractPrice: string | null;
  readonly supplierName: string | null;
  readonly supplierCountry: string | null;
  readonly supplierWebsite: string | null;
  readonly supplierWebsiteSource: string | null;
  readonly supplierWebsiteCheckedAt: Date | null;
  readonly isAnonymous: boolean;
  readonly parserVersion: number;
  readonly parsedAt: Date;
}

export const awardBidderColumns = {
  role: awardBidders.role,
  position: awardBidders.position,
  name: awardBidders.name,
  reference: awardBidders.reference,
  address: awardBidders.address,
  country: awardBidders.country,
  price: awardBidders.price,
  currency: awardBidders.currency,
  rejectionReason: awardBidders.rejectionReason,
  jvMembers: awardBidders.jvMembers,
};

export interface AwardBidderRow {
  readonly role: BidderRole;
  readonly position: number;
  readonly name: string;
  readonly reference: string | null;
  readonly address: string | null;
  readonly country: string | null;
  readonly price: string | null;
  readonly currency: string | null;
  readonly rejectionReason: string | null;
  readonly jvMembers: string[];
}

function toConsoleAwardBidder(row: AwardBidderRow): ConsoleAwardBidder {
  return {
    role: row.role,
    position: Math.max(0, row.position),
    name: row.name,
    reference: row.reference,
    address: row.address,
    country: row.country,
    price: numericOrNull(row.price),
    currency: row.currency,
    rejectionReason: row.rejectionReason,
    jvMembers: row.jvMembers.filter((member) => member.trim() !== ''),
  };
}

/** The award with its bidders, which the query hands over in role and published order. */
export function toConsoleNoticeAward(
  award: AwardRow,
  bidders: readonly AwardBidderRow[],
): ConsoleNoticeAward {
  return {
    awardDate: award.awardDate,
    contractDuration: award.contractDuration,
    currency: award.currency,
    bidOpeningPrice: numericOrNull(award.bidOpeningPrice),
    evaluatedPrice: numericOrNull(award.evaluatedPrice),
    contractPrice: numericOrNull(award.contractPrice),
    supplierName: award.supplierName,
    supplierCountry: award.supplierCountry,
    supplierWebsite: safeHttpUrl(award.supplierWebsite),
    supplierWebsiteSource: award.supplierWebsiteSource,
    supplierWebsiteCheckedAt: award.supplierWebsiteCheckedAt?.toISOString() ?? null,
    isAnonymous: award.isAnonymous,
    parserVersion: Math.max(0, award.parserVersion),
    parsedAt: award.parsedAt.toISOString(),
    bidders: bidders.map(toConsoleAwardBidder),
  };
}
