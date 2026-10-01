import { Injectable } from '@nestjs/common';
import type { EvaluationPart, EvaluationScheme, Grounding, ReviewStatus } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import {
  evaluationCriteria,
  extractionRuns,
  noticeSummaries,
  requiredDocuments,
} from '@pintell/db/schema';
import { and, eq, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { readOpportunity } from '../catalog/opportunity.js';
import { ownedBy } from './requirements.repository.js';

export interface StoredSummary {
  readonly scopeSummary: string;
  readonly scopeSummaryUz: string | null;
  readonly scopeSummaryRu: string | null;
  readonly extractionConfidence: number | null;
  readonly reviewStatus: ReviewStatus;
  readonly updatedAt: Date;
}

/** One extracted list item (criterion or required document) with its provenance. */
export interface StoredListItem {
  readonly text: string;
  readonly weightPercent: number | null;
  readonly ordinal: number;
  readonly evidenceQuote: string;
  readonly sourceDocumentId: string | null;
  readonly grounding: Grounding;
  readonly ownerOrganizationId: string | null;
  readonly runCreatedAt: Date;
}

/** An extracted evaluation criterion: the list item plus how the document scores it. */
export interface StoredCriterion extends StoredListItem {
  readonly part: EvaluationPart | null;
  readonly maxPoints: number | null;
  readonly passThreshold: number | null;
  readonly evidenceRequired: string | null;
}

function runTime(
  createdAt: typeof evaluationCriteria.createdAt | typeof requiredDocuments.createdAt,
) {
  return sql<Date>`coalesce(${extractionRuns.createdAt}, ${createdAt})`.mapWith(
    (value: string | Date) => new Date(value),
  );
}

/** Technical task Module 1 beside the requirements: summary, criteria, required documents. */
@Injectable()
export class SummaryRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async summary(noticeId: string): Promise<StoredSummary | null> {
    const [row] = await this.database.db
      .select({
        scopeSummary: noticeSummaries.scopeSummary,
        scopeSummaryUz: noticeSummaries.scopeSummaryUz,
        scopeSummaryRu: noticeSummaries.scopeSummaryRu,
        extractionConfidence: noticeSummaries.extractionConfidence,
        reviewStatus: noticeSummaries.reviewStatus,
        updatedAt: noticeSummaries.updatedAt,
      })
      .from(noticeSummaries)
      .where(eq(noticeSummaries.noticeId, noticeId))
      .limit(1);
    return row ?? null;
  }

  criteria(noticeId: string, organizationId: string): Promise<StoredCriterion[]> {
    const t = evaluationCriteria;
    return this.database.db
      .select({
        text: t.criterion,
        weightPercent: t.weightPercent,
        part: t.part,
        maxPoints: t.maxPoints,
        passThreshold: t.passThreshold,
        evidenceRequired: t.evidenceRequired,
        ordinal: t.ordinal,
        evidenceQuote: t.evidenceQuote,
        sourceDocumentId: t.sourceDocumentId,
        grounding: t.grounding,
        ownerOrganizationId: t.ownerOrganizationId,
        runCreatedAt: runTime(t.createdAt),
      })
      .from(t)
      .leftJoin(extractionRuns, eq(extractionRuns.id, t.runId))
      .where(and(eq(t.noticeId, noticeId), ownedBy(t.ownerOrganizationId, organizationId)));
  }

  /** The evaluation table the bank's own form publishes, when it publishes one. */
  async formEvaluation(noticeId: string): Promise<EvaluationScheme | null> {
    return (await readOpportunity(this.database, noticeId))?.evaluation ?? null;
  }

  documents(noticeId: string, organizationId: string): Promise<StoredListItem[]> {
    const t = requiredDocuments;
    return this.database.db
      .select({
        text: t.name,
        weightPercent: sql<number | null>`null::real`,
        ordinal: t.ordinal,
        evidenceQuote: t.evidenceQuote,
        sourceDocumentId: t.sourceDocumentId,
        grounding: t.grounding,
        ownerOrganizationId: t.ownerOrganizationId,
        runCreatedAt: runTime(t.createdAt),
      })
      .from(t)
      .leftJoin(extractionRuns, eq(extractionRuns.id, t.runId))
      .where(and(eq(t.noticeId, noticeId), ownedBy(t.ownerOrganizationId, organizationId)));
  }
}
