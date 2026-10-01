import type { NoticeSource } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { notices } from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, ne, notInArray } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';

/**
 * The potential opportunities a source forecasts (the World Bank's pipeline):
 * which projects are already past forecasting, and the forecasts it dropped.
 */
export abstract class ForecastStore {
  /** Which of these projects already have notices of their own, potential ones aside. */
  abstract projectsWithNotices(
    source: NoticeSource,
    projectIds: readonly string[],
  ): Promise<ReadonlySet<string>>;
  /**
   * Removes the source's potential notices other than `keepIds`: forecasts it
   * no longer lists (approved, dropped, or now with notices of their own).
   * A forecast an operator entered is theirs to remove, not the feed's.
   * Returns the ids removed.
   */
  abstract retirePotential(
    source: NoticeSource,
    keepIds: readonly string[],
  ): Promise<readonly string[]>;
}

@Injectable()
export class DrizzleForecastStore extends ForecastStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async projectsWithNotices(
    source: NoticeSource,
    projectIds: readonly string[],
  ): Promise<ReadonlySet<string>> {
    if (projectIds.length === 0) {
      return new Set();
    }
    const rows = await this.db
      .selectDistinct({ projectId: notices.projectId })
      .from(notices)
      .where(
        and(
          eq(notices.source, source),
          inArray(notices.projectId, [...projectIds]),
          ne(notices.opportunityKind, 'potential'),
        ),
      );
    return new Set(rows.flatMap((row) => (row.projectId === null ? [] : [row.projectId])));
  }

  async retirePotential(
    source: NoticeSource,
    keepIds: readonly string[],
  ): Promise<readonly string[]> {
    const removed = await this.db
      .delete(notices)
      .where(
        and(
          eq(notices.source, source),
          eq(notices.provenance, 'feed'),
          eq(notices.opportunityKind, 'potential'),
          keepIds.length === 0 ? undefined : notInArray(notices.id, [...keepIds]),
        ),
      )
      .returning({ id: notices.id });
    return removed.map((row) => row.id);
  }
}
