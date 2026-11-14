import { Inject, Injectable } from '@nestjs/common';
import {
  type MirrorMode,
  mirrorModeSchema,
  type MirrorRun,
  mirrorRunStatusSchema,
  type MirrorStatus,
} from '@pintell/contracts';

import type { ApiConfig } from '../../config/api-config.js';
import { InjectConfig } from '../../config/config.module.js';
import {
  type DiscrepancyCountRow,
  type DiscrepancySampleRow,
  type MirrorStateRow,
  MirrorStatusRepository,
} from './mirror-status.repository.js';

function cursorMode(value: string | null | undefined): MirrorMode | null {
  const parsed = mirrorModeSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function lastRun(row: MirrorStateRow | null): MirrorRun | null {
  if (row === null) {
    return null;
  }
  const status = mirrorRunStatusSchema.safeParse(row.lastRunStatus);
  if (row.lastRunAt === null || !status.success) {
    return null;
  }
  return {
    at: row.lastRunAt.toISOString(),
    status: status.data,
    durationMs: row.lastRunDurationMs ?? 0,
    events: row.lastRunEvents ?? 0,
    applied: row.lastRunApplied ?? 0,
    compared: row.lastRunCompared ?? 0,
    discrepancies: row.lastRunDiscrepancies ?? 0,
    error: row.lastRunError,
  };
}

function seeding(row: MirrorStateRow | null): MirrorStatus['seeding'] {
  if (row === null) {
    return null;
  }
  const { seedPhase, seedStartedAt, seedSince } = row;
  if (seedPhase === null || seedStartedAt === null) {
    return null;
  }
  return {
    phase: seedPhase,
    startedAt: seedStartedAt.toISOString(),
    since: seedSince?.toISOString() ?? null,
  };
}

/**
 * The console's view of the mirror (docs/MIRROR.md, "Operating"). Lag is an
 * upper bound: everything the feed held when the last pull read it to its end
 * is applied, so no unapplied change is older than that moment.
 */
export function toMirrorStatus(
  mode: MirrorMode,
  row: MirrorStateRow | null,
  counts: readonly DiscrepancyCountRow[],
  samples: readonly DiscrepancySampleRow[],
  now: Date,
): MirrorStatus {
  const caughtUpAt = row?.caughtUpAt ?? null;
  return {
    mode,
    cursorMode: cursorMode(row?.cursorMode),
    appliedSeq: row?.appliedSeq ?? null,
    announcedSeq: row?.announcedSeq ?? null,
    caughtUpAt: caughtUpAt?.toISOString() ?? null,
    lagSeconds:
      caughtUpAt === null
        ? null
        : Math.max(0, Math.floor((now.getTime() - caughtUpAt.getTime()) / 1000)),
    seeding: seeding(row),
    lastRun: lastRun(row),
    discrepancies: {
      total: counts.reduce((sum, item) => sum + item.count, 0),
      byField: counts.map((item) => ({ ...item })),
      samples: samples.map((item) => ({
        entity: item.entity,
        entityId: item.entityId,
        field: item.field,
        local: item.localValue,
        feed: item.feedValue,
        seq: item.seq,
        lastSeenAt: item.lastSeenAt.toISOString(),
      })),
    },
  };
}

@Injectable()
export class MirrorStatusService {
  constructor(
    @Inject(MirrorStatusRepository) private readonly repository: MirrorStatusRepository,
    @InjectConfig() private readonly config: ApiConfig,
  ) {}

  /** `GET /v1/console/mirror`. */
  async status(now: Date = new Date()): Promise<MirrorStatus> {
    const [row, counts, samples] = await Promise.all([
      this.repository.state(),
      this.repository.discrepancyCounts(),
      this.repository.discrepancySamples(),
    ]);
    return toMirrorStatus(this.config.mirror.mode, row, counts, samples, now);
  }
}
