import { describe, expect, it } from 'vitest';

import { consoleSettings } from '../testing/console-fakes.js';
import type { AiCallRowView, AiTotalsRow, AiUsageRepository } from './ai-usage.repository.js';
import { AiUsageService } from './ai-usage.service.js';

const totals: AiTotalsRow = {
  requests: 3,
  ok: 2,
  failed: 1,
  inputTokens: 13_776.4,
  outputTokens: 10_704,
  costUsd: 0.0813594,
  averageMs: 30_000.6,
};

const call: AiCallRowView = {
  id: '6f1c1c52-8b9e-4a53-a0b8-1d7c9e2f4a11',
  createdAt: new Date('2026-10-03T08:00:00.000Z'),
  feature: 'extraction',
  model: 'cleanapis.com/claude-sonnet-5',
  status: 'failed',
  failure: 'server_error',
  detail: 'Upstream provider unavailable',
  inputTokens: 0,
  outputTokens: 0,
  costUsd: 0,
  durationMs: 1200,
};

const repository: Pick<
  AiUsageRepository,
  'totals' | 'byFeature' | 'byModel' | 'byDay' | 'failures' | 'recent' | 'spend'
> = {
  totals: () => Promise.resolve(totals),
  byFeature: () => Promise.resolve([{ feature: 'extraction', ...totals }]),
  byModel: () => Promise.resolve([{ model: 'cleanapis.com/claude-sonnet-5', ...totals }]),
  byDay: () => Promise.resolve([{ day: '2026-10-03', ...totals }]),
  failures: () => Promise.resolve([{ reason: 'server_error', count: 1 }]),
  recent: () => Promise.resolve([call]),
  spend: () => Promise.resolve({ todayUsd: 0.55, monthUsd: 0.64 }),
};

describe('AiUsageService', () => {
  it('reports the window with the route, rounded counts and the latest calls', async () => {
    const service = new AiUsageService(
      repository as AiUsageRepository,
      consoleSettings({ aiRoute: 'gateway', aiGateway: 'cleanapis.com' }),
    );
    const usage = await service.usage(7, new Date('2026-10-03T12:00:00.000Z'));
    expect(usage).toMatchObject({
      windowDays: 7,
      route: 'gateway',
      gateway: 'cleanapis.com',
      extraction: { automatic: false, dailyCapUsd: 5, spentTodayUsd: 0.55, spentMonthUsd: 0.64 },
      totals: { requests: 3, failed: 1, inputTokens: 13_776, costUsd: 0.081359, averageMs: 30_001 },
      byDay: [{ day: '2026-10-03', requests: 3 }],
      failures: [{ reason: 'server_error', count: 1 }],
      recent: [{ at: '2026-10-03T08:00:00.000Z', status: 'failed', failure: 'server_error' }],
    });
  });
});
