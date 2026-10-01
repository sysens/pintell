import { Inject, Injectable } from '@nestjs/common';
import type {
  ConsoleSummary,
  ConsoleSummaryDetail,
  ConsoleSummaryListQuery,
  ConsoleSummaryListResponse,
  JsonObject,
  ReviewSummaryBody,
} from '@pintell/contracts';

import { notFound } from '../../../common/errors/app-error.js';
import { buildPage } from '../../../common/http/pagination.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { CacheService } from '../../../infrastructure/cache/cache.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { invalidField } from '../shared/errors.js';
import {
  type ReadingItemRow,
  SummariesRepository,
  type SummaryRow,
} from './summaries.repository.js';

export type SummaryStore = Pick<
  SummariesRepository,
  | 'transaction'
  | 'list'
  | 'find'
  | 'criteria'
  | 'documents'
  | 'review'
  | 'correctCriterion'
  | 'correctDocument'
>;
export type AuditWriter = Pick<AuditService, 'record'>;
export type CacheInvalidator = Pick<CacheService, 'invalidateTags'>;

export function toConsoleSummary(row: SummaryRow): ConsoleSummary {
  return {
    noticeId: row.noticeId,
    noticeTitle: row.noticeTitle ?? '',
    noticeCountry: row.noticeCountry,
    noticeDeadlineDate: row.noticeDeadlineDate,
    scopeSummary: { en: row.scopeSummary, uz: row.scopeSummaryUz, ru: row.scopeSummaryRu },
    extractionConfidence:
      row.extractionConfidence === null ? null : Math.min(1, Math.max(0, row.extractionConfidence)),
    reviewStatus: row.reviewStatus,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewedBy: row.reviewerId === null ? null : { id: row.reviewerId, name: row.reviewerName },
    reviewNote: row.reviewNote,
    runId: row.runId,
    evaluationCriteria: row.criteria,
    requiredDocuments: row.documents,
    updatedAt: row.updatedAt.toISOString(),
  };
}

interface Correction {
  readonly id: string;
  readonly before: JsonObject;
  readonly after: JsonObject;
}

/**
 * The corrections that actually change something, each with its before and
 * after. A correction naming a row that is not part of this reading is a 400:
 * the queue never edits a row it did not show.
 */
export function planCorrections(
  body: ReviewSummaryBody,
  criteria: readonly ReadingItemRow[],
  documents: readonly ReadingItemRow[],
): { criteria: Correction[]; documents: Correction[] } {
  const known = (rows: readonly ReadingItemRow[]) => new Map(rows.map((row) => [row.id, row]));
  const shownCriteria = known(criteria);
  const shownDocuments = known(documents);
  const criterionChanges = (body.criteria ?? []).flatMap((change, index): Correction[] => {
    const row = shownCriteria.get(change.id);
    if (row === undefined) {
      throw invalidField(`criteria.${String(index)}.id`, 'unknown', 'Not a row of this reading.');
    }
    if (row.text === change.criterion && row.weightPercent === change.weightPercent) {
      return [];
    }
    return [
      {
        id: row.id,
        before: { criterion: row.text, weightPercent: row.weightPercent },
        after: { criterion: change.criterion, weightPercent: change.weightPercent },
      },
    ];
  });
  const documentChanges = (body.documents ?? []).flatMap((change, index): Correction[] => {
    const row = shownDocuments.get(change.id);
    if (row === undefined) {
      throw invalidField(`documents.${String(index)}.id`, 'unknown', 'Not a row of this reading.');
    }
    return row.text === change.name
      ? []
      : [{ id: row.id, before: { name: row.text }, after: { name: change.name } }];
  });
  return { criteria: criterionChanges, documents: documentChanges };
}

function sameText(row: SummaryRow, text: NonNullable<ReviewSummaryBody['scopeSummary']>): boolean {
  return (
    row.scopeSummary === text.en &&
    (row.scopeSummaryUz ?? '') === text.uz &&
    (row.scopeSummaryRu ?? '') === text.ru
  );
}

/**
 * The review queue for scope summaries (L-31). Below the confidence threshold
 * a pass's summary, evaluation criteria and required documents wait here; an
 * approval (with or without corrections) or a rejection is recorded, audited,
 * and the tender caches are cleared so the product stops saying "needs review"
 * — or stops showing a rejected summary — at once.
 */
@Injectable()
export class SummariesService {
  constructor(
    @Inject(SummariesRepository) private readonly summaries: SummaryStore,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @Inject(CacheService) private readonly cache: CacheInvalidator,
  ) {}

  async list(query: ConsoleSummaryListQuery): Promise<ConsoleSummaryListResponse> {
    const { rows, total } = await this.summaries.list(query);
    return buildPage(rows.map(toConsoleSummary), query, { total, isEstimate: false });
  }

  async detail(noticeId: string): Promise<ConsoleSummaryDetail> {
    const row = await this.load(noticeId);
    const [criteria, documents] = await Promise.all([
      this.summaries.criteria(noticeId, row.runId),
      this.summaries.documents(noticeId, row.runId),
    ]);
    return {
      ...toConsoleSummary(row),
      criteria: criteria.map((item) => ({
        id: item.id,
        criterion: item.text,
        weightPercent: item.weightPercent,
        evidenceQuote: item.evidenceQuote,
        grounding: item.grounding,
        sourceDocumentId: item.sourceDocumentId,
      })),
      documents: documents.map((item) => ({
        id: item.id,
        name: item.text,
        evidenceQuote: item.evidenceQuote,
        grounding: item.grounding,
        sourceDocumentId: item.sourceDocumentId,
      })),
    };
  }

  /** Repeating the same decision without a new correction changes and audits nothing. */
  async review(
    noticeId: string,
    body: ReviewSummaryBody,
    actor: ConsoleActor,
    now: Date = new Date(),
  ): Promise<ConsoleSummaryDetail> {
    const before = await this.load(noticeId);
    const [criteria, documents] = await Promise.all([
      this.summaries.criteria(noticeId, before.runId),
      this.summaries.documents(noticeId, before.runId),
    ]);
    const corrections = planCorrections(body, criteria, documents);
    const text =
      body.scopeSummary === undefined || sameText(before, body.scopeSummary)
        ? null
        : body.scopeSummary;
    const note = body.note ?? null;
    const unchanged =
      before.reviewStatus === body.decision &&
      before.reviewNote === note &&
      text === null &&
      corrections.criteria.length === 0 &&
      corrections.documents.length === 0;
    if (!unchanged) {
      await this.summaries.transaction(async (tx) => {
        await this.summaries.review(
          noticeId,
          { decision: body.decision, note, reviewerId: actor.userId, at: now, text },
          tx,
        );
        for (const change of corrections.criteria) {
          const after = body.criteria?.find((item) => item.id === change.id);
          if (after !== undefined) {
            await this.summaries.correctCriterion(
              change.id,
              after.criterion,
              after.weightPercent,
              tx,
            );
          }
        }
        for (const change of corrections.documents) {
          const after = body.documents?.find((item) => item.id === change.id);
          if (after !== undefined) {
            await this.summaries.correctDocument(change.id, after.name, tx);
          }
        }
        await this.audit.record(
          auditEntry(actor, {
            action: 'notice_summary.review',
            targetType: 'notice_summary',
            targetId: noticeId,
            metadata: {
              reviewStatus: { before: before.reviewStatus, after: body.decision },
              note,
              scopeSummary:
                text === null
                  ? null
                  : {
                      before: {
                        en: before.scopeSummary,
                        uz: before.scopeSummaryUz,
                        ru: before.scopeSummaryRu,
                      },
                      after: { ...text },
                    },
              criteria: corrections.criteria.map((change) => ({ ...change })),
              documents: corrections.documents.map((change) => ({ ...change })),
            },
          }),
          tx,
        );
      });
    }
    // Also on a repeat: a first attempt may have committed and then failed here.
    await this.cache.invalidateTags(['tenders']);
    return this.detail(noticeId);
  }

  private async load(noticeId: string): Promise<SummaryRow> {
    const row = await this.summaries.find(noticeId);
    if (row === null) {
      throw notFound('The notice has no summary.');
    }
    return row;
  }
}
