import { Injectable } from '@nestjs/common';
import {
  ensureError,
  type EvidenceCheck,
  EXPERT_EVIDENCE_KEYS,
  EXPERT_EVIDENCE_RUN_TTL_SECONDS,
  parseEvidenceRun,
  type StoredExpertEvidence,
} from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { expertSearches, expertSearchEvidence } from '@pintell/db/schema';
import type { Redis } from '@pintell/server-kit';
import { and, count, eq, gte, inArray } from 'drizzle-orm';
import { InjectPinoLogger } from 'nestjs-pino';

import type { LogSink } from '../../../common/logging/log-sink.js';
import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { InjectCacheRedis } from '../../../infrastructure/redis/redis.tokens.js';

/** The evidence checks of one position: by expert, and where a new check stands. */
export interface PositionChecks {
  readonly evidence: ReadonlyMap<string, StoredExpertEvidence>;
  readonly run: EvidenceCheck;
}

const IDLE: EvidenceCheck = { state: 'idle', failureCode: null };

/**
 * The evidence checks of expert searches as the API reads them: the checks
 * the worker wrote (`expert_search_evidence`), and where a new one stands (a
 * note in Redis, `EXPERT_EVIDENCE_KEYS.run`, which the API sets and the
 * worker clears). The note is an addition to a search, never what it stands
 * on: when Redis does not answer, the checks are shown and none as under way.
 */
@Injectable()
export class ExpertEvidenceRepository {
  constructor(
    @InjectDatabase() private readonly database: DatabaseHandle,
    @InjectCacheRedis() private readonly redis: Redis,
    @InjectPinoLogger(ExpertEvidenceRepository.name) private readonly logger: LogSink,
  ) {}

  /** The checks of each position of a search, by position id. */
  async read(
    searchId: string,
    positionIds: readonly string[],
  ): Promise<Map<string, PositionChecks>> {
    if (positionIds.length === 0) {
      return new Map();
    }
    const [rows, runs] = await Promise.all([
      this.database.db
        .select({
          positionId: expertSearchEvidence.positionId,
          expertId: expertSearchEvidence.expertId,
          requirementsKey: expertSearchEvidence.requirementsKey,
          items: expertSearchEvidence.items,
          model: expertSearchEvidence.model,
          promptVersion: expertSearchEvidence.promptVersion,
          checkedAt: expertSearchEvidence.checkedAt,
        })
        .from(expertSearchEvidence)
        .where(
          and(
            eq(expertSearchEvidence.searchId, searchId),
            inArray(expertSearchEvidence.positionId, [...positionIds]),
          ),
        ),
      this.runs(searchId, positionIds),
    ]);
    const evidence = new Map(
      positionIds.map((id) => [id, new Map<string, StoredExpertEvidence>()]),
    );
    for (const { positionId, expertId, checkedAt, ...check } of rows) {
      evidence.get(positionId)?.set(expertId, { ...check, checkedAt: checkedAt.toISOString() });
    }
    return new Map(
      positionIds.map((id, index) => [
        id,
        { evidence: evidence.get(id) ?? new Map(), run: runs[index] ?? IDLE },
      ]),
    );
  }

  /** Shows the position as being checked until the worker says how it ended. */
  async markRunning(searchId: string, positionId: string): Promise<void> {
    await this.redis.set(
      EXPERT_EVIDENCE_KEYS.run(searchId, positionId),
      'running',
      'EX',
      EXPERT_EVIDENCE_RUN_TTL_SECONDS,
    );
  }

  /** Profiles checked for the organization's searches since `since`: the daily allowance's count. */
  async checkedSince(organizationId: string, since: Date): Promise<number> {
    const [row] = await this.database.db
      .select({ total: count() })
      .from(expertSearchEvidence)
      .innerJoin(expertSearches, eq(expertSearches.id, expertSearchEvidence.searchId))
      .where(
        and(
          eq(expertSearches.organizationId, organizationId),
          gte(expertSearchEvidence.checkedAt, since),
        ),
      );
    return row?.total ?? 0;
  }

  /** Where a new check of each position stands, in the order of `positionIds`. */
  private async runs(searchId: string, positionIds: readonly string[]): Promise<EvidenceCheck[]> {
    try {
      const values = await this.redis.mget(
        ...positionIds.map((id) => EXPERT_EVIDENCE_KEYS.run(searchId, id)),
      );
      return values.map(parseEvidenceRun);
    } catch (error) {
      this.logger.warn({ err: ensureError(error), searchId }, 'could not read evidence runs');
      return positionIds.map(() => IDLE);
    }
  }
}
