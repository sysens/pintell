import { DEFAULT_CLAUDE_MODEL } from '@pintell/ai';
import { PROMPT_VERSION } from '@pintell/ai/extraction';
import {
  complianceStatusSchema,
  consoleIndexStatusSchema,
  type IndexStatusReport,
} from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import type { ConsoleSettings } from '../shared/console-settings.js';
import { consoleSettings, NOW } from '../testing/console-fakes.js';
import type { StoredRun } from './compliance-status.repository.js';
import type { ExtractionHealthStore } from './extraction-health.js';
import {
  type ComplianceStore,
  type IndexCoverageStore,
  PipelineStatusService,
} from './pipeline-status.service.js';

const HOUR = 3_600_000;
const at = (hoursAgo: number): Date => new Date(NOW.getTime() - hoursAgo * HOUR);
const FULL = ['L1', 'L2', 'L3'] as const;

function run(noticeId: string, status: StoredRun['status'], hoursAgo: number): StoredRun {
  return { noticeId, layers: [...FULL], status, createdAt: at(hoursAgo), failedLayers: [] };
}

const store: ComplianceStore = {
  activeNotices: () => Promise.resolve([{ id: 'A' }, { id: 'B' }, { id: 'C' }, { id: 'D' }]),
  runs: () =>
    Promise.resolve([
      run('A', 'ok', 10),
      run('B', 'ok', 10),
      run('C', 'failed', 30),
      run('C', 'failed', 20),
      run('C', 'failed', 10),
    ]),
  // B gained a readable document after its run: L3 has something new to read.
  latestDocuments: () =>
    Promise.resolve(
      new Map([
        ['A', at(20)],
        ['B', at(2)],
      ]),
    ),
  withExtractedRows: () => Promise.resolve({ requirements: 2, experts: 1 }),
  runTotals: () =>
    Promise.resolve({
      total: 10,
      failed: 3,
      degraded: 1,
      lastRunAt: at(1).toISOString(),
      costUsd: '1.2345',
    }),
  pendingReviews: () => Promise.resolve(4),
  recentRuns: () =>
    Promise.resolve([
      {
        id: 'run-1',
        noticeId: 'A',
        title: null,
        countries: ['Uzbekistan'],
        layers: [...FULL],
        status: 'failed',
        model: DEFAULT_CLAUDE_MODEL,
        requirements: 0,
        expertPositions: 0,
        costUsd: '0.5',
        durationMs: -40,
        error: 'e'.repeat(900),
        createdAt: at(1),
      },
    ]),
};

const health: ExtractionHealthStore = {
  quality: () =>
    Promise.resolve({
      runs: 8,
      failed: 1,
      degraded: 1,
      verified: 30,
      notFound: 6,
      valueMismatch: 4,
      evaluable: 12,
      evaluableOf: 24,
    }),
  promptVersions: () =>
    Promise.resolve([
      { version: 'v8', runs: 6 },
      { version: 'v7', runs: 2 },
    ]),
  outdatedRequirements: () => Promise.resolve(9),
  spend: () => Promise.resolve({ todayUsd: 5.25, monthUsd: 20 }),
};

const INDEX_REPORT: IndexStatusReport = {
  checkedAt: NOW.toISOString(),
  enabled: true,
  embedModel: 'gemini-embedding-001',
  dimensions: 768,
  pipelineVersion: 1,
  chunks: { total: 100, embedded: 100, stale: 0 },
  sourcesByStatus: [],
  chunksBySourceType: [],
  archive: { noticesTotal: 10, noticesIndexed: 9, documentsTotal: 4, documentsIndexed: 4 },
  failed: [],
  lastIndexedAt: null,
};

function setup(settings: Partial<ConsoleSettings> = {}) {
  const coverageCalls: { algoVersion: number; members: readonly string[] | null }[] = [];
  const reportCalls: { enabled: boolean; embedModel: string }[] = [];
  const coverage: IndexCoverageStore = {
    indexReport: (options) => {
      reportCalls.push(options);
      return Promise.resolve(INDEX_REPORT);
    },
    neighbourCoverage: (algoVersion, members) => {
      coverageCalls.push({ algoVersion, members });
      return Promise.resolve({
        algoVersion,
        eligible: 8,
        current: 6,
        focusEligible: 5,
        focusCurrent: 4,
        lastComputedAt: null,
      });
    },
  };
  const service = new PipelineStatusService(store, coverage, consoleSettings(settings), health);
  return { service, coverageCalls, reportCalls };
}

describe('PipelineStatusService.compliance', () => {
  it('counts active notices exactly as the extraction sweep would decide them', async () => {
    const { service } = setup({ extractionEnabled: true });
    const status = complianceStatusSchema.parse(await service.compliance(NOW));
    expect(status.active).toEqual({
      notices: 4,
      read: 1,
      pending: 2,
      stalled: 1,
      withRequirements: 2,
      withExperts: 1,
    });
    expect(status).toMatchObject({
      autoExtract: true,
      batchSize: 25,
      modelAvailable: true,
      runs: { total: 10, failed: 3, costUsd: 1.2345 },
      reviewQueue: { pending: 4 },
    });
    expect(status.layers).toEqual([
      { layer: 'L1', enabled: true, model: null },
      { layer: 'L2', enabled: true, model: DEFAULT_CLAUDE_MODEL },
      { layer: 'L3', enabled: true, model: DEFAULT_CLAUDE_MODEL },
    ]);
    expect(status.recentRuns[0]).toMatchObject({ title: '', durationMs: 0, costUsd: 0.5 });
    expect(status.recentRuns[0]?.error).toHaveLength(500);
  });

  it('measures against L1 alone and reports paid layers off without a model key', async () => {
    const { service } = setup({ modelAvailable: false });
    const status = await service.compliance(NOW);
    expect(status.layers.map((layer) => layer.enabled)).toEqual([true, false, false]);
    // A completed deeper pass covers the rule layer. Attempts count per layer:
    // the notice whose three deep passes all failed failed its rule layer too.
    expect(status.active).toMatchObject({ read: 2, pending: 1, stalled: 1 });
  });
});

describe('PipelineStatusService.compliance health', () => {
  it('reports failure, grounding and evaluable rates, prompt drift and the spend ceiling', async () => {
    const { service } = setup();
    const status = complianceStatusSchema.parse(await service.compliance(NOW));
    expect(status.runs.degraded).toBe(1);
    expect(status.quality).toMatchObject({
      windowDays: 7,
      failureRate: 0.25,
      groundingRate: 0.75,
      evaluableShare: 0.5,
      valueMismatch: 4,
      // The version the extraction prompt is at now, whatever that is.
      currentPromptVersion: PROMPT_VERSION,
      outdatedRequirements: 9,
    });
    expect(status.spending).toEqual({
      dailyCapUsd: 5,
      monthlyCapUsd: 50,
      spentTodayUsd: 5.25,
      spentMonthUsd: 20,
      capped: 'daily',
    });
  });
});

describe('PipelineStatusService.index', () => {
  it('adds similar-award coverage of the focus group to the index report', async () => {
    const { service, coverageCalls, reportCalls } = setup();
    const report = consoleIndexStatusSchema.parse(await service.index());
    expect(report.neighbours).toMatchObject({ eligible: 8, current: 6, focusCurrent: 4 });
    expect(report.chunks.total).toBe(100);
    expect(coverageCalls[0]?.members).toContain('Uzbekistan');
    expect(reportCalls[0]?.enabled).toBe(false);
  });

  it('reports indexing enabled with the switch, keyword-only without a key', async () => {
    const { service, reportCalls } = setup({ indexingEnabled: true, embeddingsAvailable: false });
    await service.index();
    expect(reportCalls[0]).toMatchObject({ enabled: true, embedModel: 'keyword-only' });
  });
});
