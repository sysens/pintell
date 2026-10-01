import { Inject, Injectable } from '@nestjs/common';
import type {
  ArchiveProgress,
  JobAccepted,
  JsonObject,
  Partition,
  PartitionListQuery,
  PartitionListResponse,
  PartitionRescanResponse,
  PartitionRunBody,
  SyncRun,
  SyncRunListQuery,
  SyncRunListResponse,
} from '@pintell/contracts';
import { groupCountries } from '@pintell/domain/tenders';

import { AppError } from '../../../common/errors/app-error.js';
import { buildPage } from '../../../common/http/pagination.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { JobsService } from '../../../infrastructure/queue/jobs.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { archiveProgress, isPartitionDone } from '../shared/archive-progress.js';
import { type ConsoleSettings, InjectConsoleSettings } from '../shared/console-settings.js';
import { conflict } from '../shared/errors.js';
import { elapsedSeconds } from '../shared/sql.js';
import { IngestionRepository, type SyncRunRow } from './ingestion.repository.js';
import { planMissingPartitions, toPartition } from './partition-plan.js';

export type IngestionStore = Pick<
  IngestionRepository,
  | 'transaction'
  | 'syncRuns'
  | 'partitions'
  | 'findPartition'
  | 'partitionKeys'
  | 'knownWorldBankCountries'
  | 'createPartitions'
  | 'countPartitions'
  | 'resetPartition'
  | 'partitionProgress'
  | 'noticeCount'
>;
export type AuditWriter = Pick<AuditService, 'record'>;
export type JobProducer = Pick<JobsService, 'enqueue'>;

export function toSyncRun(row: SyncRunRow): SyncRun {
  return {
    id: row.id,
    source: row.source,
    trigger: row.trigger,
    status: row.status,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    durationSeconds: elapsedSeconds(row.startedAt, row.finishedAt),
    pagesRequested: row.pagesFetched + row.pagesFailed,
    pagesFetched: row.pagesFetched,
    pagesFailed: row.pagesFailed,
    noticesSeen: row.noticesSeen,
    created: row.createdCount,
    updated: row.updatedCount,
    unchanged: row.unchangedCount,
    // Seen and not stored: outside the focus group, or unusable as sent.
    skipped: row.outOfScopeCount + row.failedCount,
    upstreamTotal: row.upstreamTotal,
    errorMessage: row.error,
    notes: runNotes(row.details),
  };
}

/** The run's notes as the worker stored them in its details; anything else is ignored. */
function runNotes(details: JsonObject): string[] {
  const { notes } = details;
  return Array.isArray(notes) ? notes.filter((note) => typeof note === 'string') : [];
}

function unknownPartition(id: string): AppError {
  return new AppError('unknown_partition', 404, `The partition "${id}" does not exist.`);
}

/** Sync runs and archive partitions (L-08, L-45). */
@Injectable()
export class IngestionService {
  constructor(
    @Inject(IngestionRepository) private readonly store: IngestionStore,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @Inject(JobsService) private readonly jobs: JobProducer,
    @InjectConsoleSettings() private readonly settings: ConsoleSettings,
  ) {}

  async syncRuns(query: SyncRunListQuery): Promise<SyncRunListResponse> {
    const { rows, total } = await this.store.syncRuns(query);
    return buildPage(rows.map(toSyncRun), query, { total, isEstimate: false });
  }

  async partitions(query: PartitionListQuery): Promise<PartitionListResponse> {
    const { rows, total } = await this.store.partitions(query);
    return buildPage(rows.map(toPartition), query, { total, isEstimate: false });
  }

  /** The archive tiles of the backfill screen (legacy `BackfillPage` stat row). */
  async archive(): Promise<ArchiveProgress> {
    const [partitions, noticesStored] = await Promise.all([
      this.store.partitionProgress(),
      this.store.noticeCount(),
    ]);
    return archiveProgress(partitions, {
      enabled: this.settings.backfillEnabled,
      noticesStored,
    });
  }

  /**
   * Registers partitions for countries mirrored since the last scan (and the
   * focus group). Planned from stored rows, never from upstream: the API does
   * not call the World Bank; the next slice learns each partition's total.
   */
  async rescan(actor: ConsoleActor): Promise<PartitionRescanResponse> {
    const [existingKeys, knownCountries] = await Promise.all([
      this.store.partitionKeys(),
      this.store.knownWorldBankCountries(),
    ]);
    const planned = planMissingPartitions({
      existingKeys,
      knownCountries,
      focusOnly: this.settings.focusOnly,
      focusCountries: groupCountries(this.settings.focusGroup) ?? [],
    });
    return this.store.transaction(async (tx) => {
      const created = await this.store.createPartitions(planned, tx);
      const total = await this.store.countPartitions(tx);
      await this.audit.record(
        auditEntry(actor, {
          action: 'partition.rescan',
          targetType: 'backfill_partition',
          targetId: null,
          metadata: { created, total },
        }),
        tx,
      );
      return { created, total };
    });
  }

  /** Walk the partition again from offset 0. Repeating it is harmless. */
  async reset(id: string, actor: ConsoleActor, now: Date = new Date()): Promise<Partition> {
    const before = await this.store.findPartition(id);
    if (before === null) {
      throw unknownPartition(id);
    }
    return this.store.transaction(async (tx) => {
      const outcome = await this.store.resetPartition(id, now, tx);
      if (outcome.status === 'missing') {
        throw unknownPartition(id);
      }
      if (outcome.status === 'leased') {
        throw conflict('A backfill slice is walking this partition right now; reset it after.');
      }
      await this.audit.record(
        auditEntry(actor, {
          action: 'partition.reset',
          targetType: 'backfill_partition',
          targetId: id,
          metadata: {
            before: { status: before.status, nextOffset: before.nextOffset },
            after: { status: outcome.row.status, nextOffset: outcome.row.nextOffset },
          },
        }),
        tx,
      );
      return toPartition(outcome.row);
    });
  }

  /** Queue one backfill slice for exactly this partition (deduplicated per partition). */
  async run(id: string, body: PartitionRunBody, actor: ConsoleActor): Promise<JobAccepted> {
    if (!this.settings.backfillEnabled) {
      throw new AppError('feature_disabled', 409, 'The archive backfill is switched off.');
    }
    const partition = await this.store.findPartition(id);
    if (partition === null) {
      throw unknownPartition(id);
    }
    if (isPartitionDone(partition.status)) {
      throw conflict('This partition is already walked; reset it to walk it again.');
    }
    const job = await this.jobs.enqueue(
      'ingest',
      'backfill-slice',
      { partitionId: id, ...(body.pages === undefined ? {} : { pages: body.pages }) },
      { requestId: actor.requestId },
    );
    await this.audit.record(
      auditEntry(actor, {
        action: 'partition.run',
        targetType: 'backfill_partition',
        targetId: id,
        metadata: { jobId: job.id, deduplicated: job.deduplicated, pages: body.pages ?? null },
      }),
    );
    return { jobId: job.id, queue: job.queue };
  }
}
