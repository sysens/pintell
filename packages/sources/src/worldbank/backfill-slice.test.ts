import { describe, expect, it } from 'vitest';

import { UpstreamHttpError, UpstreamTransportError } from '../errors.js';
import { createRunStats, resolveRunStatus } from '../sync/run-stats.js';
import { createScopeFilter } from '../sync/scope.js';
import type { SourceNotice } from '../types.js';
import { type PartitionSpec, RECENT_PARTITION_KEY } from './backfill-planner.js';
import { type BackfillSliceOptions, runBackfillSlice } from './backfill-slice.js';
import type { NoticePage, PageRequest } from './notices-client.js';

const RECENT: PartitionSpec = {
  key: RECENT_PARTITION_KEY,
  kind: 'recent',
  label: 'recent',
  filters: {},
};
const INDIA: PartitionSpec = {
  key: 'country:India',
  kind: 'country',
  label: 'India',
  filters: { project_ctry_name: 'India' },
};

/** Serves `total` synthetic notices, failing at the given offsets, as the legacy ScriptedClient did. */
function scripted(total: number, failOffsets: readonly number[] = []) {
  const requested: PageRequest[] = [];
  return {
    requested,
    fetchPage(request: PageRequest): Promise<NoticePage> {
      requested.push(request);
      if (failOffsets.includes(request.offset)) {
        return Promise.reject(
          new UpstreamHttpError('worldbank-notices', `https://x/?os=${request.offset}`, 503),
        );
      }
      const count = Math.max(0, Math.min(request.rows, total - request.offset));
      const records = Array.from({ length: count }, (_, index) => ({
        id: `OP${String(request.offset + index).padStart(8, '0')}`,
        project_ctry_name: request.filters?.project_ctry_name ?? 'Kenya',
      }));
      return Promise.resolve({
        offset: request.offset,
        rows: request.rows,
        total,
        records,
        rejected: [],
      });
    },
  };
}

async function slice(
  client: BackfillSliceOptions['client'],
  overrides: Partial<BackfillSliceOptions> = {},
) {
  const written: SourceNotice[] = [];
  let leaseRenewals = 0;
  const sleeps: number[] = [];
  const stats = createRunStats('worldbank');
  const outcome = await runBackfillSlice({
    client,
    partition: { ...RECENT, nextOffset: 0, upstreamTotal: null },
    maxPages: 2,
    rowsPerPage: 100,
    maxOffset: 100_000,
    pageDelayMs: 250,
    stats,
    scope: createScopeFilter({
      focusOnly: false,
      focusCountries: new Set(),
      canonicalCountry: (name) => name,
    }),
    mapOptions: { noticeDetailUrlTemplate: 'https://example.org/{id}' },
    onPage: (notices) => {
      written.push(...notices);
      return Promise.resolve();
    },
    renewLease: () => {
      leaseRenewals += 1;
      return Promise.resolve();
    },
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
    ...overrides,
  });
  return { outcome, written, leaseRenewals, sleeps, stats };
}

describe('runBackfillSlice', () => {
  it('walks a bounded number of pages and checkpoints', async () => {
    const { outcome, written } = await slice(scripted(250));

    expect(outcome).toMatchObject({
      partitionKey: RECENT_PARTITION_KEY,
      pagesDone: 2,
      nextOffset: 200,
      upstreamTotal: 250,
      status: 'running',
      finishedPartition: false,
    });
    expect(written).toHaveLength(200);
  });

  it('resumes from the checkpoint', async () => {
    const client = scripted(250);
    const first = await slice(client, { maxPages: 1 });
    await slice(client, {
      maxPages: 1,
      partition: { ...RECENT, nextOffset: first.outcome.nextOffset, upstreamTotal: 250 },
    });

    expect(client.requested.map((request) => request.offset)).toEqual([0, 100]);
  });

  it('completes when the upstream total is reached', async () => {
    const { outcome, written } = await slice(scripted(150), { maxPages: 5 });

    expect(outcome).toMatchObject({
      status: 'completed',
      finishedPartition: true,
      nextOffset: 200,
    });
    expect(written).toHaveLength(150);
  });

  it('leaves the checkpoint on a failed page so the next slice retries it', async () => {
    const { outcome, stats } = await slice(scripted(500, [100]), { maxPages: 5 });

    expect(outcome).toMatchObject({
      pagesDone: 1,
      pagesFailed: 1,
      nextOffset: 100,
      status: 'running',
    });
    expect(outcome.lastError).toContain('503');
    expect(resolveRunStatus(stats)).toBe('partial');
  });

  it('puts a partition whose first page fails back to pending', async () => {
    const { outcome, stats } = await slice(scripted(500, [0]));

    expect(outcome).toMatchObject({ pagesDone: 0, status: 'pending', nextOffset: 0 });
    expect(resolveRunStatus(stats)).toBe('failed');
  });

  it('sends the partition filter upstream', async () => {
    const client = scripted(100);
    await slice(client, { partition: { ...INDIA, nextOffset: 0, upstreamTotal: null } });

    expect(client.requested[0]?.filters).toEqual({ project_ctry_name: 'India' });
  });

  it('subdivides a country past the offset cap instead of losing its tail', async () => {
    const { outcome } = await slice(scripted(5000), {
      partition: { ...INDIA, nextOffset: 0, upstreamTotal: null },
      maxPages: 10,
      maxOffset: 200,
    });

    expect(outcome).toMatchObject({
      status: 'subdivided',
      nextOffset: 200,
      finishedPartition: true,
    });
    expect(outcome.children[0]?.filters).toMatchObject({ project_ctry_name: 'India' });
  });

  it('completes the recent walk at the cap without splitting it', async () => {
    const { outcome } = await slice(scripted(5000), { maxPages: 10, maxOffset: 200 });

    expect(outcome).toMatchObject({ status: 'completed', children: [] });
  });

  it('renews the lease after every page and paces between pages', async () => {
    const { leaseRenewals, sleeps } = await slice(scripted(1000), { maxPages: 3 });

    expect(leaseRenewals).toBe(3);
    expect(sleeps).toEqual([250, 250]);
  });

  it("stops at once on the caller's abort rather than recording a failed page", async () => {
    const aborting = {
      fetchPage: (): Promise<NoticePage> =>
        Promise.reject(new UpstreamTransportError('worldbank-notices', 'https://x/', 'aborted')),
    };

    await expect(slice(aborting)).rejects.toMatchObject({ reason: 'aborted' });
  });
});
