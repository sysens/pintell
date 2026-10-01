import type { Database } from '@pintell/db';
import {
  backfillPartitions,
  documents,
  noticeDocuments,
  notices,
  projects,
} from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, inArray, isNotNull, notInArray, sql } from 'drizzle-orm';
import { z } from 'zod';

import { DATABASE } from '../../infra/tokens.js';
import type { PruneCandidate } from './prune.js';

const partitionCountrySchema = z.object({ country: z.string().min(1) });

/** A mirrored document removed as an orphan, with what locates its bytes. */
export interface RemovedDocument {
  readonly sha256: string | null;
  readonly storageKey: string | null;
}

export abstract class PruneStore {
  /**
   * World Bank feed notices after `afterId`, by id. A notice an operator
   * entered is never a prune candidate: they added it on purpose, whatever
   * its country.
   */
  abstract scan(afterId: string | null, limit: number): Promise<PruneCandidate[]>;
  /** Deletes notices; awards, links, requirements and scores go by cascade. */
  abstract deleteNotices(ids: readonly string[]): Promise<number>;
  /** Mirrored notice documents (ToR, bidding, other) no notice links any more. Uploads are never touched. */
  abstract deleteOrphanDocuments(): Promise<RemovedDocument[]>;
  /** Whether any document row still holds these bytes (storage is content-addressed). */
  abstract bytesStillReferenced(sha256: string): Promise<boolean>;
  abstract deleteOrphanProjects(): Promise<number>;
  /** Country partitions of the archive walk, with the country each one reads. */
  abstract countryPartitions(): Promise<{ readonly id: string; readonly country: string }[]>;
  abstract deletePartitions(ids: readonly string[]): Promise<number>;
}

@Injectable()
export class DrizzlePruneStore extends PruneStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  scan(afterId: string | null, limit: number): Promise<PruneCandidate[]> {
    return this.db
      .select({ id: notices.id, country: notices.country, countries: notices.countries })
      .from(notices)
      .where(
        and(
          eq(notices.source, 'worldbank'),
          eq(notices.provenance, 'feed'),
          afterId === null ? undefined : gt(notices.id, afterId),
        ),
      )
      .orderBy(notices.id)
      .limit(limit);
  }

  async deleteNotices(ids: readonly string[]): Promise<number> {
    if (ids.length === 0) {
      return 0;
    }
    const deleted = await this.db
      .delete(notices)
      .where(inArray(notices.id, [...ids]))
      .returning({ id: notices.id });
    return deleted.length;
  }

  async deleteOrphanDocuments(): Promise<RemovedDocument[]> {
    // Project PDFs and ESRS files are registered without a notice link by
    // design; only notice-discovered and captured files can be orphans.
    return this.db
      .delete(documents)
      .where(
        and(
          inArray(documents.origin, ['mirrored', 'captured']),
          notInArray(documents.kind, ['project_doc', 'esrs']),
          sql`not exists (select 1 from ${noticeDocuments} where ${noticeDocuments.documentId} = ${documents.id})`,
        ),
      )
      .returning({ sha256: documents.sha256, storageKey: documents.storageKey });
  }

  async bytesStillReferenced(sha256: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: documents.id })
      .from(documents)
      .where(and(eq(documents.sha256, sha256), isNotNull(documents.storageKey)))
      .limit(1);
    return row !== undefined;
  }

  async deleteOrphanProjects(): Promise<number> {
    const deleted = await this.db
      .delete(projects)
      .where(sql`not exists (select 1 from ${notices} where ${notices.projectId} = ${projects.id})`)
      .returning({ id: projects.id });
    return deleted.length;
  }

  async countryPartitions(): Promise<{ readonly id: string; readonly country: string }[]> {
    const rows = await this.db
      .select({ id: backfillPartitions.id, filters: backfillPartitions.filters })
      .from(backfillPartitions)
      .where(eq(backfillPartitions.kind, 'country'));
    return rows.flatMap((row) => {
      const filters = partitionCountrySchema.safeParse(row.filters);
      return filters.success ? [{ id: row.id, country: filters.data.country }] : [];
    });
  }

  async deletePartitions(ids: readonly string[]): Promise<number> {
    if (ids.length === 0) {
      return 0;
    }
    // Country × method children go by cascade with their country partition.
    const deleted = await this.db
      .delete(backfillPartitions)
      .where(inArray(backfillPartitions.id, [...ids]))
      .returning({ id: backfillPartitions.id });
    return deleted.length;
  }
}
