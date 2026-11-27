import { Injectable } from '@nestjs/common';
import {
  ensureError,
  type ErrorCode,
  EXPERT_LOOKUP_KEYS,
  EXPERT_LOOKUP_RUN_TTL_SECONDS,
  type ExpertLookup,
  type ExpertLookupState,
  parseLookupRun,
} from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { expertLookups, experts } from '@pintell/db/schema';
import type { Redis } from '@pintell/server-kit';
import { and, count, eq, gte } from 'drizzle-orm';
import { InjectPinoLogger } from 'nestjs-pino';

import type { LogSink } from '../../../common/logging/log-sink.js';
import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { InjectCacheRedis } from '../../../infrastructure/redis/redis.tokens.js';

/** Where a new lookup of an expert stands. */
export interface LookupRun {
  readonly state: ExpertLookupState;
  readonly failureCode: ErrorCode | null;
}

/** An expert as a lookup sees them: whether there is anything to look up by, and what was found. */
export interface LookupSubject {
  readonly hasProfileAddress: boolean;
  readonly lookup: ExpertLookup | null;
}

const IDLE: LookupRun = { state: 'idle', failureCode: null };

/**
 * The lookups of directory experts as the API reads them: what the worker
 * found (`expert_lookups`), and where a new one stands (a note in Redis,
 * `EXPERT_LOOKUP_KEYS.run`, which the API sets and the worker clears). When
 * Redis does not answer, what was found is shown and nothing as under way.
 */
@Injectable()
export class ExpertLookupRepository {
  constructor(
    @InjectDatabase() private readonly database: DatabaseHandle,
    @InjectCacheRedis() private readonly redis: Redis,
    @InjectPinoLogger(ExpertLookupRepository.name) private readonly logger: LogSink,
  ) {}

  /** Null for an expert the directory does not hold. */
  async find(expertId: string): Promise<LookupSubject | null> {
    const [row] = await this.database.db
      .select({
        linkedinUrl: experts.linkedinUrl,
        positions: expertLookups.positions,
        project: expertLookups.project,
        workEmail: expertLookups.workEmail,
        personalEmail: expertLookups.personalEmail,
        checkedAt: expertLookups.checkedAt,
      })
      .from(experts)
      .leftJoin(expertLookups, eq(expertLookups.expertId, experts.id))
      .where(eq(experts.id, expertId))
      .limit(1);
    if (row === undefined) {
      return null;
    }
    return {
      hasProfileAddress: row.linkedinUrl !== null,
      lookup:
        row.checkedAt === null || row.positions === null
          ? null
          : {
              positions: row.positions,
              project: row.project,
              workEmail: row.workEmail,
              personalEmail: row.personalEmail,
              checkedAt: row.checkedAt.toISOString(),
            },
    };
  }

  async run(expertId: string): Promise<LookupRun> {
    try {
      return parseLookupRun(await this.redis.get(EXPERT_LOOKUP_KEYS.run(expertId)));
    } catch (error) {
      this.logger.warn({ err: ensureError(error), expertId }, 'could not read the lookup run');
      return IDLE;
    }
  }

  /** Shows the expert as being looked up until the worker says how it ended. */
  async markRunning(expertId: string): Promise<void> {
    await this.redis.set(
      EXPERT_LOOKUP_KEYS.run(expertId),
      'running',
      'EX',
      EXPERT_LOOKUP_RUN_TTL_SECONDS,
    );
  }

  /** Lookups the organization asked for since `since` that found something: its allowance's count. */
  async lookedUpSince(organizationId: string, since: Date): Promise<number> {
    const [row] = await this.database.db
      .select({ total: count() })
      .from(expertLookups)
      .where(
        and(eq(expertLookups.organizationId, organizationId), gte(expertLookups.checkedAt, since)),
      );
    return row?.total ?? 0;
  }
}
