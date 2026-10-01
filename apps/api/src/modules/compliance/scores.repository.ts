import { Injectable } from '@nestjs/common';
import { type DatabaseHandle, excluded, latestFxQuotes, type StoredFxQuote } from '@pintell/db';
import { complianceScores, matchScores } from '@pintell/db/schema';
import { and, eq } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

/**
 * Version written to `match_scores.scorer_version`, shared with the worker's
 * `recompute-scores` job (apps/worker score-notice.ts, `MATCH_SCORER_VERSION`):
 * both write rows from the same `scoreMatch` inputs, so they must agree.
 */
export const MATCH_SCORER_VERSION = 1;

export type ComplianceScoreRow = Omit<
  typeof complianceScores.$inferInsert,
  'organizationId' | 'noticeId'
>;
export type MatchScoreRow = Omit<typeof matchScores.$inferInsert, 'organizationId' | 'noticeId'>;

/**
 * The cached figures list views sort by. Caches only: every verdict and every
 * match endpoint recomputes, then writes here on the way out.
 */
@Injectable()
export class ScoresRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /** `null` removes the row: an assessment with nothing to assess is "not assessed", not zero. */
  async saveCompliance(
    organizationId: string,
    noticeId: string,
    row: ComplianceScoreRow | null,
  ): Promise<void> {
    const c = complianceScores;
    if (row === null) {
      await this.database.db
        .delete(c)
        .where(and(eq(c.organizationId, organizationId), eq(c.noticeId, noticeId)));
      return;
    }
    await this.database.db
      .insert(c)
      .values({ ...row, organizationId, noticeId })
      .onConflictDoUpdate({
        target: [c.organizationId, c.noticeId],
        set: {
          status: excluded(c.status),
          score: excluded(c.score),
          ceiling: excluded(c.ceiling),
          earned: excluded(c.earned),
          openWeight: excluded(c.openWeight),
          lost: excluded(c.lost),
          total: excluded(c.total),
          requirements: excluded(c.requirements),
          satisfied: excluded(c.satisfied),
          blocked: excluded(c.blocked),
          selfDeclared: excluded(c.selfDeclared),
          computedAt: excluded(c.computedAt),
        },
      });
  }

  async saveMatch(organizationId: string, noticeId: string, row: MatchScoreRow): Promise<void> {
    const m = matchScores;
    await this.database.db
      .insert(m)
      .values({ ...row, organizationId, noticeId })
      .onConflictDoUpdate({
        target: [m.organizationId, m.noticeId],
        set: {
          score: excluded(m.score),
          hardEligibilityPass: excluded(m.hardEligibilityPass),
          breakdown: excluded(m.breakdown),
          explanation: excluded(m.explanation),
          scorerVersion: excluded(m.scorerVersion),
          computedAt: excluded(m.computedAt),
        },
      });
  }

  /** The newest quote per currency, with its date: units of the currency per US dollar. */
  latestQuotes(): Promise<Record<string, StoredFxQuote>> {
    return latestFxQuotes(this.database.db);
  }
}
