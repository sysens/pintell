import type { RunRecord } from '@pintell/domain/compliance';
import { describe, expect, it } from 'vitest';

import { AppError } from '../../common/errors/app-error.js';
import { consoleSettings, FakeJobs } from '../console/testing/console-fakes.js';
import type {
  AnalysisNotice,
  AnalysisReadInputs,
  AnalysisRequestOutcome,
  AnalysisRequestWrite,
} from './analysis.repository.js';
import { AnalysisService, type AnalysisStore } from './analysis.service.js';

const NOW = new Date('2026-10-05T10:00:00Z');
const TENDER = 'ADB-CSRN-126011';

interface StoredRequest {
  charged: boolean;
  firstRequestedAt: Date;
  requestedAt: Date;
}

class MemoryAnalysisStore implements AnalysisStore {
  readonly notices = new Map<string, AnalysisNotice>([[TENDER, { id: TENDER, open: true }]]);
  runs: RunRecord[] = [];
  latestDocumentAt: Date | null = null;
  readonly requests = new Map<string, StoredRequest>();

  notice(noticeId: string): Promise<AnalysisNotice | null> {
    return Promise.resolve(this.notices.get(noticeId) ?? null);
  }

  readInputs(noticeId: string): Promise<AnalysisReadInputs> {
    const times = [...this.requests.entries()]
      .filter(([key]) => key.endsWith(`|${noticeId}`))
      .map(([, request]) => request.requestedAt.getTime());
    return Promise.resolve({
      runs: this.runs,
      latestDocumentAt: this.latestDocumentAt,
      lastRequestAt: times.length === 0 ? null : new Date(Math.max(...times)),
    });
  }

  requested(organizationId: string, noticeId: string): Promise<boolean> {
    return Promise.resolve(this.requests.has(`${organizationId}|${noticeId}`));
  }

  usedToday(organizationId: string, dayStart: Date): Promise<number> {
    const used = [...this.requests.entries()].filter(
      ([key, request]) =>
        key.startsWith(`${organizationId}|`) &&
        request.charged &&
        request.firstRequestedAt >= dayStart,
    ).length;
    return Promise.resolve(used);
  }

  async record(write: AnalysisRequestWrite): Promise<AnalysisRequestOutcome> {
    const key = `${write.organizationId}|${write.noticeId}`;
    const existing = this.requests.get(key);
    const charge = write.charge && existing === undefined;
    const used = await this.usedToday(write.organizationId, write.dayStart);
    if (charge && used >= write.limit) {
      return { status: 'over_quota', used };
    }
    this.requests.set(key, {
      charged: existing?.charged ?? charge,
      firstRequestedAt: existing?.firstRequestedAt ?? write.now,
      requestedAt: write.now,
    });
    return { status: 'recorded', charged: charge, used: charge ? used + 1 : used };
  }
}

function setup(settings: { modelAvailable?: boolean; analysisDailyLimit?: number } = {}) {
  const store = new MemoryAnalysisStore();
  const jobs = new FakeJobs();
  const service = new AnalysisService(store, jobs, consoleSettings(settings));
  return { store, jobs, service };
}

const fullRead = (minutesAgo: number): RunRecord => ({
  layers: 'L1,L2,L3',
  status: 'ok',
  createdAt: new Date(NOW.getTime() - minutesAgo * 60_000),
});

describe('AnalysisService', () => {
  it('starts the first read of a tender on request and counts it against the day', async () => {
    const { service, jobs } = setup();
    const response = await service.request('org-a', 'user-a', TENDER, NOW);
    expect(response).toMatchObject({
      state: 'queued',
      charged: true,
      requested: true,
      quota: { used: 1, limit: 20 },
    });
    expect(jobs.named('extract-notice')).toEqual([
      { noticeId: TENDER, layers: ['L1', 'L2', 'L3'], reason: 'requested' },
    ]);
  });

  it('answers the next organization from the shared read, free and without reading again', async () => {
    const { service, store, jobs } = setup();
    store.runs = [fullRead(5)];
    const response = await service.request('org-b', 'user-b', TENDER, NOW);
    expect(response).toMatchObject({ state: 'done', charged: false, quota: { used: 0 } });
    expect(jobs.queued).toEqual([]);
  });

  it('joins a read under way, and never charges an organization twice for one tender', async () => {
    const { service, jobs } = setup();
    await service.request('org-a', 'user-a', TENDER, NOW);
    const again = await service.request('org-a', 'user-a', TENDER, NOW);
    expect(again).toMatchObject({ state: 'queued', charged: false, quota: { used: 1 } });
    expect(jobs.named('extract-notice')).toHaveLength(1);
  });

  it('reads a tender again for free when a document arrived after its read', async () => {
    const { service, store, jobs } = setup();
    store.runs = [fullRead(60)];
    store.latestDocumentAt = new Date(NOW.getTime() - 10 * 60_000);
    const response = await service.request('org-a', 'user-a', TENDER, NOW);
    expect(response).toMatchObject({ state: 'queued', charged: false });
    expect(jobs.named('extract-notice')).toHaveLength(1);
  });

  it('refuses a new tender once the day is used up, until UTC midnight', async () => {
    const { service, store } = setup({ analysisDailyLimit: 1 });
    store.notices.set('OP-2', { id: 'OP-2', open: true });
    await service.request('org-a', 'user-a', TENDER, NOW);
    const refused = service.request('org-a', 'user-a', 'OP-2', NOW);
    await expect(refused).rejects.toMatchObject({
      code: 'quota_exhausted',
      status: 429,
      retryAfterSeconds: 14 * 3600,
    });
    // Another organization has its own allowance.
    await expect(service.request('org-b', 'user-b', 'OP-2', NOW)).resolves.toMatchObject({
      charged: true,
    });
  });

  it('refuses a closed or unknown tender, and any request without a model', async () => {
    const { service, store } = setup();
    store.notices.set('OP-CLOSED', { id: 'OP-CLOSED', open: false });
    await expect(service.request('org-a', 'u', 'OP-CLOSED', NOW)).rejects.toMatchObject({
      code: 'conflict',
    });
    await expect(service.request('org-a', 'u', 'OP-404', NOW)).rejects.toBeInstanceOf(AppError);
    const offline = setup({ modelAvailable: false });
    await expect(offline.service.request('org-a', 'u', TENDER, NOW)).rejects.toMatchObject({
      code: 'feature_disabled',
    });
    await expect(offline.service.view('org-a', TENDER, NOW)).resolves.toMatchObject({
      state: 'none',
      available: false,
    });
  });
});
