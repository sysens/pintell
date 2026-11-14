import {
  envBoolean,
  envInt,
  type IfiConnection,
  type MirrorEnv,
  mirrorConnection,
  mirrorEnv,
} from '@pintell/server-kit';
import type { MirrorMode } from '@pintell/contracts';
import { z } from 'zod';

/**
 * The worker's part of the IFI Aggregator mirror (docs/MIRROR.md): the shared
 * connection fragment plus the batch limits only the puller reads. The cadence
 * of the fallback pull is MIRROR_INTERVAL_MINUTES among the tunables.
 */
export const mirrorWorkerEnvSchema = z.object({
  ...mirrorEnv.shape,
  /**
   * Pintell's own aggregation (bank syncs, pipeline, backfill, project syncs,
   * FX, sanctions, link discovery, award parsing). Off is what MIRROR_MODE=write
   * requires: the feed and the old ingest would otherwise write the same rows.
   */
  INGEST_ENABLED: envBoolean(true),
  /** Feed events per page (the aggregator caps a page at 500 and about 4 MB). */
  MIRROR_BATCH_LIMIT: envInt(1, 500).default(200),
  /** List items per page while re-seeding; each costs one detail request. */
  MIRROR_SEED_PAGE_LIMIT: envInt(1, 500).default(50),
  /**
   * How long one pull may read before it hands over to a continuation job, so
   * a long catch-up never holds the queue (or a deploy's drain) for long.
   */
  MIRROR_RUN_BUDGET_SECONDS: envInt(10, 600).default(90),
  /**
   * Documents per pull whose bytes are copied into Pintell's bucket at once
   * because an open focus notice links them; 0 copies only on first read.
   */
  MIRROR_EAGER_BYTES_LIMIT: envInt(0, 500).default(25),
  /**
   * Where write mode's first re-seed starts reading the lists (`updatedSince`),
   * e.g. the day the aggregator imported Pintell's data; unset reads them whole.
   */
  MIRROR_SEED_SINCE: z.union([z.iso.date(), z.iso.datetime()]).optional(),
});

export type MirrorWorkerEnv = z.output<typeof mirrorWorkerEnvSchema>;

/** What the mirror processors read; `connection` is null exactly when the mode is off. */
export interface MirrorSettings {
  readonly mode: MirrorMode;
  readonly connection: IfiConnection | null;
  readonly batchLimit: number;
  readonly seedPageLimit: number;
  readonly runBudgetMs: number;
  readonly eagerBytesLimit: number;
  readonly seedSince: Date | null;
}

export function mirrorSettings(env: MirrorWorkerEnv): MirrorSettings {
  const { mode, connection } = mirrorConnection(env satisfies MirrorEnv);
  return {
    mode,
    connection,
    batchLimit: env.MIRROR_BATCH_LIMIT,
    seedPageLimit: env.MIRROR_SEED_PAGE_LIMIT,
    runBudgetMs: env.MIRROR_RUN_BUDGET_SECONDS * 1000,
    eagerBytesLimit: env.MIRROR_EAGER_BYTES_LIMIT,
    seedSince: env.MIRROR_SEED_SINCE === undefined ? null : new Date(env.MIRROR_SEED_SINCE),
  };
}

/**
 * Write mode refuses to start while Pintell's own aggregation is on: one
 * config change (INGEST_ENABLED=false) switches every one of those schedules
 * off, and this check makes forgetting it a boot failure, not a silent race.
 */
export function checkWriteMode(env: MirrorWorkerEnv, context: z.RefinementCtx): void {
  if (env.MIRROR_MODE === 'write' && env.INGEST_ENABLED) {
    context.addIssue({
      code: 'custom',
      path: ['INGEST_ENABLED'],
      message:
        'must be false while MIRROR_MODE=write: the change feed replaces the bank syncs, ' +
        'backfill, harvest discovery and award parsing, which would otherwise write the same rows',
    });
  }
}
