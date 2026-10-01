import { Readable } from 'node:stream';

import { Inject, Injectable, StreamableFile } from '@nestjs/common';
import type {
  CategoryExportQuery,
  CategoryExportResponse,
  CategoryExportRow,
  CategoryImportBody,
  CategoryImportResult,
} from '@pintell/contracts';
import {
  type CategoryReviewExportRow,
  categoryReviewHeader,
  formatCategoryReviewRow,
  planCategoryCorrection,
} from '@pintell/domain/tenders';

import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { CacheService } from '../../../infrastructure/cache/cache.service.js';
import { noticeSourceUrl } from '../../catalog/source-urls.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import {
  type AwardReviewRow,
  CategoriesRepository,
  type CategoryRow,
  type StoredCategory,
} from './categories.repository.js';
import type { AuditWriter, CacheInvalidator } from './requirements.service.js';

const CSV_BATCH = 500;
const MAX_REPORTED_ERRORS = 100;

export type CategoryStore = Pick<
  CategoriesRepository,
  'transaction' | 'exportRows' | 'awardBatch' | 'storedCategories' | 'applyCorrection'
>;

export function toExportRow(row: CategoryRow): CategoryExportRow {
  const countries =
    row.countries.length > 0 ? row.countries : row.country === null ? [] : [row.country];
  return {
    noticeId: row.noticeId,
    title: row.title ?? '',
    countries: countries.filter((country) => country.trim() !== '' && country.length <= 100),
    noticeType: row.noticeType ?? '',
    procurementGroup: row.procurementGroup,
    procurementMethodName: row.procurementMethodName,
    category: row.category,
    subcategory: row.subcategory,
    audience: row.audience,
    categorySource: row.categorySource,
    confidence: row.confidence === null ? null : Math.min(1, Math.max(0, row.confidence)),
    rationale: row.rationale,
  };
}

export function toReviewRow(row: AwardReviewRow): CategoryReviewExportRow {
  return {
    noticeId: row.noticeId,
    category: row.category,
    subcategory: row.subcategory,
    title: row.title,
    projectName: row.projectName,
    country: row.country,
    procurementGroup: row.procurementGroup,
    procurementMethodCode: row.procurementMethodCode,
    supplierName: row.supplierName,
    supplierCountry: row.supplierCountry,
    contractPrice: row.contractPrice,
    currency: row.currency,
    awardDate: row.awardDate,
    categorySource: row.categorySource,
    onPanel: row.supplierName !== null,
    sourceUrl: noticeSourceUrl(row.source, row.noticeId, row.adbProjectUrl),
  };
}

type ImportError = CategoryImportResult['errors'][number];

/**
 * Validates every row before any is written (legacy D41: a half-applied
 * spreadsheet is the one state nobody can reason about): duplicates in the
 * upload and unknown notices are reported, and then nothing is applied.
 */
export function validateImport(
  rows: CategoryImportBody['rows'],
  stored: readonly StoredCategory[],
): { errors: ImportError[]; notFound: number; duplicates: number } {
  const known = new Set(stored.map((notice) => notice.id));
  const seen = new Set<string>();
  const errors: ImportError[] = [];
  let notFound = 0;
  let duplicates = 0;
  rows.forEach((row, index) => {
    if (seen.has(row.noticeId)) {
      duplicates += 1;
      errors.push({ row: index, noticeId: row.noticeId, code: 'duplicate' });
    } else if (!known.has(row.noticeId)) {
      notFound += 1;
      errors.push({ row: index, noticeId: row.noticeId, code: 'not_found' });
    }
    seen.add(row.noticeId);
  });
  return { errors: errors.slice(0, MAX_REPORTED_ERRORS), notFound, duplicates };
}

/** Category review export (JSON per the contract, or CSV for a spreadsheet) and import. */
@Injectable()
export class CategoriesService {
  constructor(
    @Inject(CategoriesRepository) private readonly categories: CategoryStore,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @Inject(CacheService) private readonly cache: CacheInvalidator,
  ) {}

  async export(query: CategoryExportQuery): Promise<CategoryExportResponse> {
    const { rows, total } = await this.categories.exportRows(query);
    return { items: rows.map(toExportRow), total };
  }

  /**
   * The award-notice spreadsheet (domain `CATEGORY_REVIEW_EXPORT_COLUMNS`),
   * streamed in batches so a 5,000-row export never sits in memory whole.
   * Starts with a byte-order mark: Excel then reads the file as UTF-8.
   */
  exportCsv(query: CategoryExportQuery): StreamableFile {
    const categories = this.categories;
    async function* lines(): AsyncGenerator<string> {
      yield `\u{feff}${categoryReviewHeader()}\r\n`;
      let offset = 0;
      while (offset < query.limit) {
        const size = Math.min(CSV_BATCH, query.limit - offset);
        const batch = await categories.awardBatch(query, offset, size);
        if (batch.length > 0) {
          yield `${batch.map((row) => formatCategoryReviewRow(toReviewRow(row))).join('\r\n')}\r\n`;
        }
        if (batch.length < size) {
          return;
        }
        offset += batch.length;
      }
    }
    return new StreamableFile(Readable.from(lines()), {
      type: 'text/csv; charset=utf-8',
      disposition: 'attachment; filename="category-review.csv"',
    });
  }

  async import(
    body: CategoryImportBody,
    actor: ConsoleActor,
    now: Date = new Date(),
  ): Promise<CategoryImportResult> {
    const received = body.rows.length;
    const result = await this.categories.transaction(async (tx) => {
      const ids = [...new Set(body.rows.map((row) => row.noticeId))];
      const stored = await this.categories.storedCategories(ids, tx);
      const validation = validateImport(body.rows, stored);
      if (validation.errors.length > 0) {
        return { received, updated: 0, unchanged: 0, ...validation };
      }
      const current = new Map(stored.map((notice) => [notice.id, notice]));
      let updated = 0;
      let unchanged = 0;
      for (const row of body.rows) {
        const notice = current.get(row.noticeId);
        if (notice === undefined) {
          continue;
        }
        const plan = planCategoryCorrection(
          {
            category: notice.category,
            subcategory: notice.subcategory,
            source: notice.categorySource,
          },
          row,
        );
        if (plan.action === 'change') {
          await this.categories.applyCorrection(notice.id, plan, now, tx);
          updated += 1;
        } else {
          // `protected`: already a person's decision (`manual`); not overwritten by an import.
          unchanged += 1;
        }
      }
      await this.audit.record(
        auditEntry(actor, {
          action: 'category.import',
          targetType: 'notice',
          targetId: null,
          metadata: { received, updated, unchanged },
        }),
        tx,
      );
      return { received, updated, unchanged, notFound: 0, duplicates: 0, errors: [] };
    });
    // Also when nothing changed: a first attempt may have committed and then failed here.
    if (result.errors.length === 0) {
      await this.cache.invalidateTags(['tenders']);
    }
    return result;
  }
}
