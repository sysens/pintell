import { Injectable } from '@nestjs/common';
import { type DatabaseHandle, type ExtractionSpend, publicExtractionSpend } from '@pintell/db';
import { extractionRuns, requirements } from '@pintell/db/schema';
import { and, desc, eq, gte, isNotNull, isNull, ne, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll } from '../shared/sql.js';

/** Public extraction runs of a window, with the grounding their rows earned. */
export interface QualityWindow {
  readonly runs: number;
  readonly failed: number;
  readonly degraded: number;
  readonly verified: number;
  readonly notFound: number;
  readonly valueMismatch: number;
  /** Verified rows whose tree names only profile fields (runs that recorded it). */
  readonly evaluable: number;
  /** Verified rows of the runs that recorded `evaluable` — the share's denominator. */
  readonly evaluableOf: number;
}

export interface PromptVersionCount {
  readonly version: string;
  readonly runs: number;
}

/** A counter a run wrote into `stats`, or 0 for a run written before it existed. */
function stat(name: string) {
  return sql<number>`coalesce(sum((${extractionRuns.stats}->>${name})::int), 0)`.mapWith(Number);
}

/**
 * Reads behind the console's extraction health (failure, grounding and
 * evaluable rates, prompt drift) and the spend ceilings. Public runs of
 * purpose `extraction` only: an upload is its organization's business and a
 * summary call reads no criteria.
 */
@Injectable()
export class ExtractionHealthRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  private publicSince(since: Date) {
    return and(
      isNull(extractionRuns.ownerOrganizationId),
      eq(extractionRuns.purpose, 'extraction'),
      ne(extractionRuns.status, 'running'),
      gte(extractionRuns.createdAt, since),
    );
  }

  async quality(since: Date): Promise<QualityWindow> {
    const [row] = await this.database.db
      .select({
        runs: countAll(),
        failed: countAll(sql`${extractionRuns.status} = 'failed'`),
        degraded: countAll(sql`${extractionRuns.status} = 'degraded'`),
        verified: stat('verified'),
        notFound: stat('notFound'),
        valueMismatch: stat('valueMismatch'),
        evaluable: stat('evaluable'),
        evaluableOf:
          sql<number>`coalesce(sum((${extractionRuns.stats}->>'verified')::int) filter (where ${extractionRuns.stats} ? 'evaluable'), 0)`.mapWith(
            Number,
          ),
      })
      .from(extractionRuns)
      .where(this.publicSince(since));
    return (
      row ?? {
        runs: 0,
        failed: 0,
        degraded: 0,
        verified: 0,
        notFound: 0,
        valueMismatch: 0,
        evaluable: 0,
        evaluableOf: 0,
      }
    );
  }

  promptVersions(since: Date): Promise<PromptVersionCount[]> {
    return this.database.db
      .select({
        version: sql<string>`${extractionRuns.promptVersion}`,
        runs: countAll(),
      })
      .from(extractionRuns)
      .where(and(this.publicSince(since), isNotNull(extractionRuns.promptVersion)))
      .groupBy(extractionRuns.promptVersion)
      .orderBy(desc(countAll()));
  }

  /** Public model-read requirements whose run used another prompt version than `current`. */
  async outdatedRequirements(current: string): Promise<number> {
    const [row] = await this.database.db
      .select({ count: countAll() })
      .from(requirements)
      .innerJoin(extractionRuns, eq(extractionRuns.id, requirements.runId))
      .where(
        and(
          isNull(requirements.ownerOrganizationId),
          ne(requirements.layer, 'L1'),
          isNotNull(extractionRuns.promptVersion),
          ne(extractionRuns.promptVersion, current),
        ),
      );
    return row?.count ?? 0;
  }

  spend(now: Date): Promise<ExtractionSpend> {
    return publicExtractionSpend(this.database.db, now);
  }
}
