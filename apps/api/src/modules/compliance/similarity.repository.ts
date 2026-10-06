import { Injectable } from '@nestjs/common';
import type { DatabaseHandle } from '@pintell/db';
import { similarityJudgements } from '@pintell/db/schema';
import { and, countDistinct, eq, gte, inArray } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

/** Criterion id → the fingerprints of the records judged similar for it. */
export type SimilarRecords = ReadonlyMap<string, ReadonlySet<string>>;

export const NO_SIMILAR_RECORDS: SimilarRecords = new Map();

/** The organization's AI similarity judgements (M3 §4.3), always scoped to it. */
@Injectable()
export class SimilarityRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  private rows(organizationId: string, criterionIds: readonly string[]) {
    return this.database.db
      .select({
        criterionId: similarityJudgements.criterionId,
        fingerprint: similarityJudgements.recordFingerprint,
        similar: similarityJudgements.similar,
      })
      .from(similarityJudgements)
      .where(
        and(
          eq(similarityJudgements.organizationId, organizationId),
          inArray(similarityJudgements.criterionId, [...criterionIds]),
        ),
      );
  }

  /** The "yes" answers the assessment reads; a "no" never reaches a verdict. */
  async similar(organizationId: string, criterionIds: readonly string[]): Promise<SimilarRecords> {
    if (criterionIds.length === 0) {
      return NO_SIMILAR_RECORDS;
    }
    const similar = new Map<string, Set<string>>();
    for (const row of await this.rows(organizationId, criterionIds)) {
      if (row.similar) {
        similar.set(
          row.criterionId,
          (similar.get(row.criterionId) ?? new Set()).add(row.fingerprint),
        );
      }
    }
    return similar;
  }

  /** `criterionId|fingerprint` pairs judged either way, so none is asked twice. */
  async judged(organizationId: string, criterionIds: readonly string[]): Promise<Set<string>> {
    if (criterionIds.length === 0) {
      return new Set();
    }
    const rows = await this.rows(organizationId, criterionIds);
    return new Set(rows.map((row) => `${row.criterionId}|${row.fingerprint}`));
  }

  async criteriaJudgedSince(organizationId: string, since: Date): Promise<number> {
    const [row] = await this.database.db
      .select({ total: countDistinct(similarityJudgements.criterionId) })
      .from(similarityJudgements)
      .where(
        and(
          eq(similarityJudgements.organizationId, organizationId),
          gte(similarityJudgements.createdAt, since),
        ),
      );
    return row?.total ?? 0;
  }
}
