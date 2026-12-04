import { Inject, Injectable } from '@nestjs/common';
import { DEFAULT_CLAUDE_MODEL } from '@pintell/ai';
import { PROMPT_VERSION } from '@pintell/ai/extraction';
import { GEMINI_EMBEDDING_MODEL, KEYWORD_ONLY_MODEL } from '@pintell/ai/embeddings';
import {
  type ComplianceStatus,
  type ConsoleIndexStatus,
  EXTRACTION_LAYERS,
  type ExtractionLayer,
} from '@pintell/contracts';
import { defaultLayers, layerLabel, pendingDecision } from '@pintell/domain/compliance';
import { groupCountries } from '@pintell/domain/tenders';
import { SIMILAR_AWARDS_ALGO_VERSION } from '@pintell/search';

import { type ConsoleSettings, InjectConsoleSettings } from '../shared/console-settings.js';
import { numericValue } from '../shared/sql.js';
import {
  activeNoticeCondition,
  type ActiveNotice,
  ComplianceStatusRepository,
  type StoredRun,
} from './compliance-status.repository.js';
import { type ExtractionHealthStore, extractionHealth } from './extraction-health.js';
import { ExtractionHealthRepository } from './extraction-health.repository.js';
import { IndexCoverageRepository } from './index-coverage.repository.js';

export type ComplianceStore = Pick<
  ComplianceStatusRepository,
  | 'activeNotices'
  | 'runs'
  | 'latestDocuments'
  | 'withExtractedRows'
  | 'runTotals'
  | 'pendingReviews'
  | 'recentRuns'
>;
export type IndexCoverageStore = Pick<IndexCoverageRepository, 'indexReport' | 'neighbourCoverage'>;

/** The extract-pending sweep's default batch (`@pintell/jobs` extractPendingPayload). */
const SWEEP_BATCH_SIZE = 25;
const RECENT_RUNS = 20;
const MAX_ERROR_CHARS = 500;

export interface ReadCounts {
  readonly read: number;
  readonly pending: number;
  readonly stalled: number;
}

/**
 * Where each active notice stands at `depth`, decided by the same
 * `pendingDecision` the extraction sweep uses, so the screen and the sweep can
 * never disagree: settled → read, still worth a run → pending, attempts
 * exhausted without a success → stalled.
 */
export function classifyActive(
  active: readonly ActiveNotice[],
  runs: readonly StoredRun[],
  latestDocuments: ReadonlyMap<string, Date>,
  depth: readonly ExtractionLayer[],
): ReadCounts {
  const byNotice = new Map<string, StoredRun[]>();
  for (const run of runs) {
    const list = byNotice.get(run.noticeId) ?? [];
    list.push(run);
    byNotice.set(run.noticeId, list);
  }
  const counts = { read: 0, pending: 0, stalled: 0 };
  for (const notice of active) {
    const decision = pendingDecision({
      requested: depth,
      runs: (byNotice.get(notice.id) ?? []).map((run) => ({
        layers: layerLabel(run.layers),
        status: run.status,
        createdAt: run.createdAt,
        failedLayers: run.failedLayers,
      })),
      latestDocumentAt: latestDocuments.get(notice.id) ?? null,
    });
    switch (decision) {
      case 'settled':
        counts.read += 1;
        break;
      case 'read':
        counts.pending += 1;
        break;
      case 'exhausted':
        counts.stalled += 1;
        break;
    }
  }
  return counts;
}

/** `GET /v1/console/compliance` (L-46) and `GET /v1/console/index` (L-49). */
@Injectable()
export class PipelineStatusService {
  constructor(
    @Inject(ComplianceStatusRepository) private readonly repository: ComplianceStore,
    @Inject(IndexCoverageRepository) private readonly coverage: IndexCoverageStore,
    @InjectConsoleSettings() private readonly settings: ConsoleSettings,
    @Inject(ExtractionHealthRepository) private readonly health: ExtractionHealthStore,
  ) {}

  async compliance(now: Date = new Date()): Promise<ComplianceStatus> {
    const { modelAvailable } = this.settings;
    const depth = defaultLayers(modelAvailable);
    const condition = activeNoticeCondition(now, groupCountries(this.settings.focusGroup));
    const caps = {
      dailyUsd: this.settings.extractionDailyCapUsd,
      monthlyUsd: this.settings.extractionMonthlyCapUsd,
    };
    const [active, runs, latestDocuments, extracted, totals, pending, recent, health] =
      await Promise.all([
        this.repository.activeNotices(condition),
        this.repository.runs(condition),
        this.repository.latestDocuments(condition),
        this.repository.withExtractedRows(condition),
        this.repository.runTotals(),
        this.repository.pendingReviews(),
        this.repository.recentRuns(RECENT_RUNS),
        extractionHealth(this.health, now, caps, PROMPT_VERSION),
      ]);
    const counts = classifyActive(active, runs, latestDocuments, depth);
    return {
      checkedAt: now.toISOString(),
      autoExtract: this.settings.extractionEnabled,
      batchSize: SWEEP_BATCH_SIZE,
      modelAvailable,
      layers: EXTRACTION_LAYERS.map((layer) => {
        const usesModel = layer !== 'L1';
        return {
          layer,
          enabled: !usesModel || modelAvailable,
          model: usesModel && modelAvailable ? DEFAULT_CLAUDE_MODEL : null,
        };
      }),
      active: {
        notices: active.length,
        ...counts,
        withRequirements: extracted.requirements,
        withExperts: extracted.experts,
      },
      runs: {
        total: totals.total,
        failed: totals.failed,
        degraded: totals.degraded,
        lastRunAt: totals.lastRunAt,
        costUsd: numericValue(totals.costUsd),
      },
      reviewQueue: { pending },
      recentRuns: recent.map((run) => ({
        id: run.id,
        noticeId: run.noticeId,
        title: run.title ?? '',
        countries: run.countries,
        layers: run.layers,
        status: run.status,
        model: run.model,
        requirements: run.requirements,
        expertPositions: run.expertPositions,
        costUsd: numericValue(run.costUsd),
        durationMs: run.durationMs === null ? null : Math.max(0, run.durationMs),
        error: run.error === null ? null : run.error.slice(0, MAX_ERROR_CHARS),
        createdAt: run.createdAt.toISOString(),
      })),
      quality: health.quality,
      spending: health.spending,
    };
  }

  /** The index as PostgreSQL reports it, with the similar-award neighbour coverage beside it. */
  async index(): Promise<ConsoleIndexStatus> {
    const [report, neighbours] = await Promise.all([
      this.coverage.indexReport({
        enabled: this.settings.indexingEnabled,
        embedModel: this.settings.embeddingsAvailable ? GEMINI_EMBEDDING_MODEL : KEYWORD_ONLY_MODEL,
      }),
      this.coverage.neighbourCoverage(
        SIMILAR_AWARDS_ALGO_VERSION,
        groupCountries(this.settings.focusGroup),
      ),
    ]);
    return { ...report, neighbours };
  }
}
