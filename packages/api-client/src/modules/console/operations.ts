import {
  type AiUsage,
  aiUsageSchema,
  API_ROUTES,
  type ArchiveProgress,
  archiveProgressSchema,
  type ClassificationReport,
  classificationReportSchema,
  type classifyActionBodySchema,
  complianceStatusSchema,
  type ConsoleIndexStatus,
  consoleIndexStatusSchema,
  type ConsoleJob,
  consoleJobSchema,
  consoleOverviewSchema,
  type ConsoleRadarStatus,
  consoleRadarStatusSchema,
  consoleQueuesSchema,
  consoleSystemSchema,
  type harvestActionBodySchema,
  type HarvestReport,
  harvestReportSchema,
  jobAcceptedSchema,
  type MirrorStatus,
  mirrorStatusSchema,
  type neighboursActionBodySchema,
  partitionListResponseSchema,
  partitionRescanResponseSchema,
  partitionSchema,
  type pruneActionBodySchema,
  type reindexActionBodySchema,
  syncRunListResponseSchema,
  type backfillActionBodySchema,
  type ComplianceStatus,
  type ConsoleOverview,
  type ConsoleQueues,
  type ConsoleSystem,
  type enrichActionBodySchema,
  type extractActionBodySchema,
  type JobAccepted,
  type Partition,
  type partitionListQuerySchema,
  type PartitionListResponse,
  type PartitionRescanResponse,
  type partitionRunBodySchema,
  type syncActionBodySchema,
  type syncRunListQuerySchema,
  type SyncRunListResponse,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../../transport.js';
import type { BodyOf, QueryOf } from '../../types.js';

export type SyncRunListParams = QueryOf<typeof syncRunListQuerySchema>;
export type PartitionListParams = QueryOf<typeof partitionListQuerySchema>;
export type PartitionRunInput = BodyOf<typeof partitionRunBodySchema>;
export type SyncActionInput = BodyOf<typeof syncActionBodySchema>;
export type BackfillActionInput = BodyOf<typeof backfillActionBodySchema>;
export type EnrichActionInput = BodyOf<typeof enrichActionBodySchema>;
export type ExtractActionInput = BodyOf<typeof extractActionBodySchema>;
export type PruneActionInput = BodyOf<typeof pruneActionBodySchema>;
export type HarvestActionInput = BodyOf<typeof harvestActionBodySchema>;
export type ClassifyActionInput = BodyOf<typeof classifyActionBodySchema>;
export type ReindexActionInput = BodyOf<typeof reindexActionBodySchema>;
export type NeighboursActionInput = BodyOf<typeof neighboursActionBodySchema>;

const routes = API_ROUTES.console;

/** Dashboards, ingestion and the pipelines behind them. */
export function consoleOperationsApi(t: Transport) {
  return {
    overview: (options?: CallOptions): Promise<ConsoleOverview> =>
      t.json(
        { method: 'GET', path: routes.overview, signal: options?.signal },
        consoleOverviewSchema,
      ),
    system: (options?: CallOptions): Promise<ConsoleSystem> =>
      t.json({ method: 'GET', path: routes.system, signal: options?.signal }, consoleSystemSchema),
    queues: (options?: CallOptions): Promise<ConsoleQueues> =>
      t.json({ method: 'GET', path: routes.queues, signal: options?.signal }, consoleQueuesSchema),
    complianceStatus: (options?: CallOptions): Promise<ComplianceStatus> =>
      t.json(
        { method: 'GET', path: routes.compliance, signal: options?.signal },
        complianceStatusSchema,
      ),
    aiUsage: (days: number, options?: CallOptions): Promise<AiUsage> =>
      t.json(
        { method: 'GET', path: routes.aiUsage, query: { days }, signal: options?.signal },
        aiUsageSchema,
      ),
    radarStatus: (options?: CallOptions): Promise<ConsoleRadarStatus> =>
      t.json(
        { method: 'GET', path: routes.radar, signal: options?.signal },
        consoleRadarStatusSchema,
      ),
    indexStatus: (options?: CallOptions): Promise<ConsoleIndexStatus> =>
      t.json(
        { method: 'GET', path: routes.index, signal: options?.signal },
        consoleIndexStatusSchema,
      ),
    harvestReport: (options?: CallOptions): Promise<HarvestReport> =>
      t.json({ method: 'GET', path: routes.harvest, signal: options?.signal }, harvestReportSchema),
    classificationReport: (options?: CallOptions): Promise<ClassificationReport> =>
      t.json(
        { method: 'GET', path: routes.classification, signal: options?.signal },
        classificationReportSchema,
      ),
    /** One queued job, followed until it ends (`queue` and `jobId` from a `JobAccepted`). */
    job: (queue: string, jobId: string, options?: CallOptions): Promise<ConsoleJob> =>
      t.json(
        { method: 'GET', path: routes.job(queue, jobId), signal: options?.signal },
        consoleJobSchema,
      ),
    /** The IFI Aggregator mirror: mode, cursor, lag, last pull, open differences. */
    mirror: (options?: CallOptions): Promise<MirrorStatus> =>
      t.json({ method: 'GET', path: routes.mirror, signal: options?.signal }, mirrorStatusSchema),
    syncRuns: (
      query: SyncRunListParams = {},
      options?: CallOptions,
    ): Promise<SyncRunListResponse> =>
      t.json(
        { method: 'GET', path: routes.syncRuns, query, signal: options?.signal },
        syncRunListResponseSchema,
      ),
    partitions: {
      list: (
        query: PartitionListParams = {},
        options?: CallOptions,
      ): Promise<PartitionListResponse> =>
        t.json(
          { method: 'GET', path: routes.partitions.list, query, signal: options?.signal },
          partitionListResponseSchema,
        ),
      summary: (options?: CallOptions): Promise<ArchiveProgress> =>
        t.json(
          { method: 'GET', path: routes.partitions.summary, signal: options?.signal },
          archiveProgressSchema,
        ),
      rescan: (options?: CallOptions): Promise<PartitionRescanResponse> =>
        t.json(
          { method: 'POST', path: routes.partitions.rescan, signal: options?.signal },
          partitionRescanResponseSchema,
        ),
      reset: (id: string, options?: CallOptions): Promise<Partition> =>
        t.json(
          { method: 'POST', path: routes.partitions.reset(id), signal: options?.signal },
          partitionSchema,
        ),
      run: (
        id: string,
        body: PartitionRunInput = {},
        options?: CallOptions,
      ): Promise<JobAccepted> =>
        t.json(
          { method: 'POST', path: routes.partitions.run(id), body, signal: options?.signal },
          jobAcceptedSchema,
        ),
    },
    actions: {
      sync: (body: SyncActionInput, options?: CallOptions): Promise<JobAccepted> =>
        t.json(
          { method: 'POST', path: routes.actions.sync, body, signal: options?.signal },
          jobAcceptedSchema,
        ),
      backfill: (body: BackfillActionInput = {}, options?: CallOptions): Promise<JobAccepted> =>
        t.json(
          { method: 'POST', path: routes.actions.backfill, body, signal: options?.signal },
          jobAcceptedSchema,
        ),
      enrich: (body: EnrichActionInput, options?: CallOptions): Promise<JobAccepted> =>
        t.json(
          { method: 'POST', path: routes.actions.enrich, body, signal: options?.signal },
          jobAcceptedSchema,
        ),
      extract: (body: ExtractActionInput = {}, options?: CallOptions): Promise<JobAccepted> =>
        t.json(
          { method: 'POST', path: routes.actions.extract, body, signal: options?.signal },
          jobAcceptedSchema,
        ),
      prune: (body: PruneActionInput = {}, options?: CallOptions): Promise<JobAccepted> =>
        t.json(
          { method: 'POST', path: routes.actions.prune, body, signal: options?.signal },
          jobAcceptedSchema,
        ),
      harvest: (body: HarvestActionInput = {}, options?: CallOptions): Promise<JobAccepted> =>
        t.json(
          { method: 'POST', path: routes.actions.harvest, body, signal: options?.signal },
          jobAcceptedSchema,
        ),
      classify: (body: ClassifyActionInput, options?: CallOptions): Promise<JobAccepted> =>
        t.json(
          { method: 'POST', path: routes.actions.classify, body, signal: options?.signal },
          jobAcceptedSchema,
        ),
      reindex: (body: ReindexActionInput = {}, options?: CallOptions): Promise<JobAccepted> =>
        t.json(
          { method: 'POST', path: routes.actions.reindex, body, signal: options?.signal },
          jobAcceptedSchema,
        ),
      neighbours: (body: NeighboursActionInput = {}, options?: CallOptions): Promise<JobAccepted> =>
        t.json(
          { method: 'POST', path: routes.actions.neighbours, body, signal: options?.signal },
          jobAcceptedSchema,
        ),
    },
  };
}

export type ConsoleOperationsApi = ReturnType<typeof consoleOperationsApi>;
