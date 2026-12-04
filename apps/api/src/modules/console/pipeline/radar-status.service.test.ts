import { RADAR_RULES_VERSION } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { type FailedJobLike, lastSweepDue, radarFailuresSince, sweepState } from './radar-sweep.js';
import {
  type FailedRadarJobs,
  RadarStatusService,
  type RadarStatusStore,
} from './radar-status.service.js';

const NOW = new Date('2026-12-02T09:00:00.000Z');
const SWEEP = new Date('2026-12-02T05:17:02.000Z');
const at = (iso: string): number => Date.parse(iso);

const listing = (nameKey: string, fetchedAt: string) => ({
  source: 'idb',
  nameKey,
  sanctionedBy: 'WBG cross debarment',
  from: '2019-07-22',
  until: null,
  fetchedAt: new Date(fetchedAt),
});

function store(overrides: Partial<RadarStatusStore> = {}): RadarStatusStore {
  return {
    lastSweep: () => Promise.resolve({ startedAt: SWEEP, queued: 812, panelRefreshed: false }),
    noticeCoverage: () =>
      Promise.resolve({ total: 4210, current: 4100, outdated: 90, missing: 20 }),
    projectCoverage: (_version, since) =>
      Promise.resolve({
        total: 815,
        current: 812,
        outdated: 0,
        missing: 3,
        behind: since === null ? 0 : 3,
      }),
    isrCounts: () => Promise.resolve({ parsed: 1200, failed: 4, notIsr: 2 }),
    isrProblems: () =>
      Promise.resolve([
        {
          documentId: '34412345',
          projectId: 'P162263',
          status: 'failed',
          error: 'http_status: 404',
          fetchedAt: new Date('2026-12-01T05:30:00.000Z'),
        },
      ]),
    sanctionList: () =>
      Promise.resolve({
        // Pintell's own copy and the feed's: one listing.
        rows: [
          listing('royal dizayn', '2026-11-15T02:28:01Z'),
          listing('royal dizayn', '2026-11-24T19:06:50Z'),
        ],
        mirror: { cursorMode: 'write', caughtUpAt: new Date('2026-12-01T16:57:00.000Z') },
      }),
    panel: () => Promise.resolve({ fetchedAt: new Date('2026-11-30T03:37:00.000Z'), cases: 172 }),
    alerts: () => Promise.resolve({ notifications: 9, tenders: 3, organizations: 2 }),
    ...overrides,
  };
}

function queue(jobs: readonly FailedJobLike[] | Error): FailedRadarJobs {
  return {
    enrich: {
      getFailed: () => (jobs instanceof Error ? Promise.reject(jobs) : Promise.resolve([...jobs])),
    },
  };
}

const failedProject: FailedJobLike = {
  name: 'radar-project',
  data: { projectId: 'P178286', refresh: false },
  failedReason: '  statement timeout  ',
  finishedOn: at('2026-12-02T05:40:00.000Z'),
};

describe('RadarStatusService', () => {
  it('reports a sweep that ran, what it left behind and the lists it screens against', async () => {
    const older: FailedJobLike = { ...failedProject, finishedOn: at('2026-12-01T06:00:00.000Z') };
    const other: FailedJobLike = { ...failedProject, name: 'parse-award' };
    const service = new RadarStatusService(store(), queue([failedProject, other, older]));
    const status = await service.status(NOW);
    expect(status).toMatchObject({
      rulesVersion: RADAR_RULES_VERSION,
      sweep: {
        dueAt: '2026-12-02T05:17:00.000Z',
        state: 'ran',
        last: { startedAt: SWEEP.toISOString(), queued: 812, panelRefreshed: false },
        projects: 815,
        behind: 3,
        failed: 1,
        failedCapped: false,
        recentFailures: [
          {
            projectId: 'P178286',
            reason: 'statement timeout',
            failedAt: '2026-12-02T05:40:00.000Z',
          },
        ],
      },
      notices: { total: 4210, current: 4100, outdated: 90, missing: 20 },
      projects: { total: 815, current: 812, missing: 3 },
      isr: { parsed: 1200, failed: 4, notIsr: 2, problems: [{ projectId: 'P162263' }] },
      // Dated by the mirror's last full read, not the rows' stamps.
      sanctions: {
        confirmedAt: '2026-12-01T16:57:00.000Z',
        listings: 1,
        freshDays: 14,
        daysLeft: 13,
        stopsOn: '2026-12-16',
        stale: false,
      },
      panel: { cases: 172, stale: false },
      alerts: { windowDays: 7, notifications: 9, tenders: 3, organizations: 2 },
    });
    expect(status.projects).not.toHaveProperty('behind');
  });

  it('shows a missed sweep, a list that stopped screening and an unreadable queue as such', async () => {
    const service = new RadarStatusService(
      store({
        lastSweep: () =>
          Promise.resolve({
            startedAt: new Date('2026-11-29T05:17:01.000Z'),
            queued: 790,
            panelRefreshed: true,
          }),
        sanctionList: () =>
          Promise.resolve({
            rows: [listing('royal dizayn', '2026-11-15T02:28:01Z')],
            mirror: null,
          }),
        panel: () => Promise.resolve({ fetchedAt: null, cases: 0 }),
      }),
      queue(new Error('connect ECONNREFUSED')),
    );
    const status = await service.status(NOW);
    expect(status.sweep).toMatchObject({ state: 'missed', failed: null, recentFailures: [] });
    expect(status.sanctions).toMatchObject({ daysLeft: -3, stopsOn: '2026-11-30', stale: true });
    expect(status.panel).toEqual({ fetchedAt: null, cases: 0, stale: true });
  });

  it('says so when no sweep was ever logged, and has no list without rows', async () => {
    const service = new RadarStatusService(
      store({
        lastSweep: () => Promise.resolve(null),
        sanctionList: () => Promise.resolve({ rows: [], mirror: null }),
      }),
      queue([]),
    );
    const status = await service.status(NOW);
    expect(status.sweep).toMatchObject({ state: 'never', last: null, behind: null, failed: 0 });
    expect(status.sanctions).toMatchObject({
      confirmedAt: null,
      listings: 0,
      daysLeft: null,
      stale: true,
    });
  });
});

describe('radar sweep schedule', () => {
  it('was last due today at 05:17 UTC once that passed, else yesterday', () => {
    expect(lastSweepDue(NOW).toISOString()).toBe('2026-12-02T05:17:00.000Z');
    expect(lastSweepDue(new Date('2026-12-02T05:16:59.000Z')).toISOString()).toBe(
      '2026-12-01T05:17:00.000Z',
    );
  });

  it('gives the queue two hours to reach a due sweep before calling it missed', () => {
    const due = new Date('2026-12-02T05:17:00.000Z');
    const yesterday = new Date('2026-12-01T05:17:00.000Z');
    expect(sweepState(yesterday, due, new Date('2026-12-02T07:00:00.000Z'))).toBe('waiting');
    expect(sweepState(yesterday, due, new Date('2026-12-02T07:18:00.000Z'))).toBe('missed');
    expect(sweepState(new Date('2026-12-02T05:14:00.000Z'), due, NOW)).toBe('ran');
    expect(sweepState(null, due, NOW)).toBe('never');
  });

  it('marks the failure count a lower bound when the whole scan is newer than the sweep', () => {
    const jobs = [failedProject, failedProject];
    expect(radarFailuresSince(jobs, SWEEP, 2, 1)).toMatchObject({ failed: 2, capped: true });
    expect(radarFailuresSince(jobs, SWEEP, 2, 1).recent).toHaveLength(1);
    expect(radarFailuresSince(jobs, SWEEP, 3, 1)).toMatchObject({ capped: false });
    const unreadable: FailedJobLike = { name: 'radar-project', data: {}, finishedOn: undefined };
    expect(radarFailuresSince([unreadable], SWEEP, 10, 5)).toMatchObject({ failed: 0 });
  });
});
