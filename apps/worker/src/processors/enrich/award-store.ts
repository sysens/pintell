import type { Database } from '@pintell/db';
import { awardBidders, contractAwards, notices } from '@pintell/db/schema';
import { chunkId } from '@pintell/documents/chunking';
import { AWARD_NOTICE_TYPE } from '@pintell/domain/tenders';
import { ChunkIndexer } from '@pintell/search';
import { Inject, Injectable } from '@nestjs/common';
import { and, type AnyColumn, eq, isNotNull, isNull, lt, or, type SQL, sql } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
import type { AwardRows } from './award-rows.js';

export interface AwardNotice {
  readonly id: string;
  readonly noticeDate: string | null;
  /** The body as received (the parser reads the template's line structure), else the sanitised one. */
  readonly body: string;
}

export abstract class AwardStore {
  /**
   * Award notices due a parse: never parsed, parsed by a parser older than
   * `belowVersion`, or changed upstream since they were parsed.
   */
  abstract pending(limit: number, belowVersion: number): Promise<AwardNotice[]>;
  /** The award row and its bidders, replaced together. */
  abstract save(noticeId: string, rows: AwardRows): Promise<void>;
  /** Re-derives the indexed chunks' `is_award` flag (L-39); returns the chunk rows changed. */
  abstract stampAwardFlags(noticeIds: readonly string[]): Promise<number>;
}

@Injectable()
export class DrizzleAwardStore extends AwardStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  stampAwardFlags(noticeIds: readonly string[]): Promise<number> {
    return new ChunkIndexer(this.db, { chunkId }).stampAwardFlags(noticeIds);
  }

  async pending(limit: number, belowVersion: number): Promise<AwardNotice[]> {
    const rows = await this.db
      .select({
        id: notices.id,
        noticeDate: notices.noticeDate,
        bodyRaw: notices.bodyRaw,
        bodyHtml: notices.bodyHtml,
      })
      .from(notices)
      .leftJoin(contractAwards, eq(contractAwards.noticeId, notices.id))
      .where(
        and(
          eq(notices.noticeType, AWARD_NOTICE_TYPE),
          or(isNotNull(notices.bodyRaw), isNotNull(notices.bodyHtml)),
          or(
            isNull(contractAwards.noticeId),
            lt(contractAwards.parserVersion, belowVersion),
            lt(contractAwards.parsedAt, notices.updatedAt),
          ),
        ),
      )
      .orderBy(sql`${notices.noticeDate} desc nulls last`, notices.id)
      .limit(limit);
    return rows.flatMap((row) => {
      const body = row.bodyRaw ?? row.bodyHtml;
      return body === null ? [] : [{ id: row.id, noticeDate: row.noticeDate, body }];
    });
  }

  async save(noticeId: string, rows: AwardRows): Promise<void> {
    await this.db.transaction(async (tx) => {
      // A website found for the previous winner does not belong to a new one.
      const sameWinner = sql`${contractAwards.supplierNameKey} is not distinct from excluded.supplier_name_key`;
      const keepIfSameWinner = (column: AnyColumn): SQL =>
        sql`case when ${sameWinner} then ${column} else null end`;
      await tx
        .insert(contractAwards)
        .values({ ...rows.award, noticeId })
        .onConflictDoUpdate({
          target: contractAwards.noticeId,
          set: {
            ...rows.award,
            supplierWebsite: keepIfSameWinner(contractAwards.supplierWebsite),
            supplierWebsiteSource: keepIfSameWinner(contractAwards.supplierWebsiteSource),
            supplierWebsiteCheckedAt: keepIfSameWinner(contractAwards.supplierWebsiteCheckedAt),
          },
        });
      // A re-parse can change every list; the bidders are rewritten, never merged.
      await tx.delete(awardBidders).where(eq(awardBidders.noticeId, noticeId));
      if (rows.bidders.length > 0) {
        await tx
          .insert(awardBidders)
          .values(rows.bidders.map((bidder) => ({ ...bidder, noticeId })));
      }
    });
  }
}
