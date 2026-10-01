import type { ExtractionLayer, Grounding, NoticeSource } from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import {
  evaluationCriteria,
  expertPositions,
  extractionRuns,
  notices,
  requiredDocuments,
  requirements,
} from '@pintell/db/schema';
import { and, eq, gte, lt, type SQL, sql } from 'drizzle-orm';
import { type PgColumn, type PgTable, unionAll } from 'drizzle-orm/pg-core';

import type { EvidenceOrigin, ExtractedKind, PeriodRange } from './corpus-grounding.js';

/** The provenance columns every extracted table carries (`extractionProvenance()`). */
interface ProvenanceColumns {
  readonly noticeId: PgColumn;
  readonly layer: PgColumn;
  readonly grounding: PgColumn;
  readonly ownerOrganizationId: PgColumn;
  readonly sourceDocumentId: PgColumn;
  readonly createdAt: PgColumn;
}

function monthStart(period: string): Date {
  return new Date(`${period}-01T00:00:00.000Z`);
}

function nextMonthStart(period: string): Date {
  const start = monthStart(period);
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
}

/** Rows created within the range's months (UTC), both ends included. */
export function withinRange(createdAt: PgColumn, range: PeriodRange): SQL | undefined {
  return and(
    range.from === null ? undefined : gte(createdAt, monthStart(range.from)),
    range.to === null ? undefined : lt(createdAt, nextMonthStart(range.to)),
  );
}

function tallyArm(
  db: Executor,
  kind: ExtractedKind,
  table: PgTable,
  columns: ProvenanceColumns,
  range: PeriodRange,
) {
  const period = sql<string>`to_char(${columns.createdAt} at time zone 'UTC', 'YYYY-MM')`;
  const evidence = sql<EvidenceOrigin>`case when ${columns.ownerOrganizationId} is not null then 'upload' when ${columns.sourceDocumentId} is not null then 'document' else 'body' end`;
  return db
    .select({
      kind: sql<ExtractedKind>`${kind}::text`.as('kind'),
      layer: sql<ExtractionLayer>`${columns.layer}`.as('layer'),
      source: sql<NoticeSource>`${notices.source}`.as('source'),
      period: period.as('period'),
      evidence: evidence.as('evidence'),
      grounding: sql<Grounding>`${columns.grounding}`.as('grounding'),
      count: sql<number>`count(*)`.mapWith(Number).as('count'),
    })
    .from(table)
    .innerJoin(notices, eq(notices.id, columns.noticeId))
    .where(withinRange(columns.createdAt, range))
    .groupBy(columns.layer, notices.source, period, evidence, columns.grounding);
}

/**
 * Stored rows counted per kind, layer, notice source, month, evidence origin
 * and grounding state — a few hundred groups however large the corpus, so
 * the aggregation runs in the database and the rates are computed here.
 */
export function groundingCountsQuery(db: Executor, range: PeriodRange) {
  return unionAll(
    tallyArm(db, 'requirement', requirements, requirements, range),
    tallyArm(db, 'expert_position', expertPositions, expertPositions, range),
    tallyArm(db, 'evaluation_criterion', evaluationCriteria, evaluationCriteria, range),
    tallyArm(db, 'required_document', requiredDocuments, requiredDocuments, range),
  );
}

/** Extraction runs per status over the same months. */
export function runCountsQuery(db: Executor, range: PeriodRange) {
  return db
    .select({
      status: extractionRuns.status,
      count: sql<number>`count(*)`.mapWith(Number),
    })
    .from(extractionRuns)
    .where(withinRange(extractionRuns.createdAt, range))
    .groupBy(extractionRuns.status);
}
