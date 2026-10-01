import type { NoticeSource } from '@pintell/contracts';
import { type Database, inheritProjectSectors } from '@pintell/db';
import { projects } from '@pintell/db/schema';
import type { DueProject } from '@pintell/sources';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, lt, lte, or, sql } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
import type { ProjectUpdate } from './project-rows.js';

/** A project row keyed apart, so the key can never be part of an update. */
export interface KeyedProject {
  readonly id: string;
  readonly set: ProjectUpdate;
}

/** Projects a source adapter mirrors itself: stated by its notices, then read from its registry. */
export abstract class SourceProjectStore {
  /**
   * Writes projects as notices state them: new ones are created, and one no
   * registry has answered for yet is refreshed; a registry-mirrored project
   * is never overwritten by the lighter record.
   */
  abstract saveStated(rows: readonly KeyedProject[]): Promise<void>;
  /** The source's projects whose registry read is missing or older than `staleBefore`, and not waiting out a retry. */
  abstract due(
    source: NoticeSource,
    now: Date,
    staleBefore: Date,
    limit: number,
  ): Promise<DueProject[]>;
  /** A registry read that did not produce the project: why, and when to ask again. */
  abstract recordMiss(
    projectId: string,
    miss: {
      readonly at: Date;
      readonly retryAt: Date;
      readonly error: string;
      readonly failed: boolean;
    },
  ): Promise<void>;
}

@Injectable()
export class DrizzleSourceProjectStore extends SourceProjectStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async saveStated(rows: readonly KeyedProject[]): Promise<void> {
    for (const { id, set } of rows) {
      await this.db
        .insert(projects)
        .values({ ...set, id })
        .onConflictDoUpdate({
          target: projects.id,
          set,
          setWhere: isNull(projects.documentsFetchedAt),
        });
    }
    await inheritProjectSectors(this.db, { projectIds: rows.map((row) => row.id) });
  }

  async due(
    source: NoticeSource,
    now: Date,
    staleBefore: Date,
    limit: number,
  ): Promise<DueProject[]> {
    const rows = await this.db
      .select({ id: projects.id, country: projects.country })
      .from(projects)
      .where(
        and(
          eq(projects.source, source),
          or(isNull(projects.documentsFetchedAt), lt(projects.documentsFetchedAt, staleBefore)),
          or(isNull(projects.nextRetryAt), lte(projects.nextRetryAt, now)),
        ),
      )
      .orderBy(sql`${projects.documentsFetchedAt} asc nulls first`, asc(projects.id))
      .limit(limit);
    return rows.map((row) => ({ id: row.id, country: row.country ?? '' }));
  }

  async recordMiss(
    projectId: string,
    miss: {
      readonly at: Date;
      readonly retryAt: Date;
      readonly error: string;
      readonly failed: boolean;
    },
  ): Promise<void> {
    await this.db
      .update(projects)
      .set({
        lastAttemptAt: miss.at,
        nextRetryAt: miss.retryAt,
        lastError: miss.error.slice(0, 1000),
        // A registry that simply lacks the project is an answer, not a failure.
        ...(miss.failed ? { errorCount: sql`${projects.errorCount} + 1` } : {}),
      })
      .where(eq(projects.id, projectId));
  }
}
