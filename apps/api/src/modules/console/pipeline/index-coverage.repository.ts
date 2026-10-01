import { Injectable } from '@nestjs/common';
import type { IndexStatusReport, NeighbourCoverage } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { indexedSources, notices, similarAwards } from '@pintell/db/schema';
import { IndexStatus } from '@pintell/search';
import { and, arrayOverlaps, eq, inArray, isNotNull, ne, or, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll, isoInstant } from '../shared/sql.js';

function inGroup(members: readonly string[] | null): SQL {
  if (members === null || members.length === 0) {
    return sql`false`;
  }
  return (
    or(inArray(notices.country, [...members]), arrayOverlaps(notices.countries, [...members])) ??
    sql`false`
  );
}

/** What the retrieval index and the neighbour lists cover (legacy `--status` reports). */
@Injectable()
export class IndexCoverageRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /** Read live through `@pintell/search` (no cache: see `IndexStatus`). */
  indexReport(options: { enabled: boolean; embedModel: string }): Promise<IndexStatusReport> {
    return new IndexStatus(this.database.db).report(options);
  }

  /**
   * How much of the mirror holds similar-award neighbours (legacy
   * `compute_similar_awards --status`). Eligibility mirrors the finder's: an
   * indexed notice with a direction it can match awards on.
   */
  async neighbourCoverage(
    algoVersion: number,
    members: readonly string[] | null,
  ): Promise<NeighbourCoverage> {
    const current = sql`exists (select 1 from ${similarAwards} where ${similarAwards.noticeId} = ${notices.id} and ${similarAwards.algoVersion} = ${algoVersion})`;
    const focus = inGroup(members);
    const [[counts], [latest]] = await Promise.all([
      this.database.db
        .select({
          eligible: countAll(),
          current: countAll(current),
          focusEligible: countAll(focus),
          focusCurrent: countAll(sql`${focus} and ${current}`),
        })
        .from(notices)
        .innerJoin(indexedSources, eq(indexedSources.sourceKey, sql`'notice:' || ${notices.id}`))
        .where(
          and(
            eq(indexedSources.status, 'indexed'),
            ne(notices.category, 'unknown'),
            or(
              ne(notices.category, 'consulting'),
              and(isNotNull(notices.subcategory), ne(notices.subcategory, 'other')),
            ),
          ),
        ),
      this.database.db
        .select({ at: isoInstant(sql`max(${similarAwards.computedAt})`) })
        .from(similarAwards)
        .where(eq(similarAwards.algoVersion, algoVersion)),
    ]);
    return {
      algoVersion,
      eligible: counts?.eligible ?? 0,
      current: counts?.current ?? 0,
      focusEligible: counts?.focusEligible ?? 0,
      focusCurrent: counts?.focusCurrent ?? 0,
      lastComputedAt: latest?.at ?? null,
    };
  }
}
