import type { ExtractionRunRow, ExtractionRunStatus } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { COMPLIANCE_REFRESH, complianceRefreshInterval, hasRunningRun } from './refresh-interval';

const NOW = Date.parse('2026-09-24T10:00:00Z');

function run(status: ExtractionRunStatus): ExtractionRunRow {
  return {
    id: `run_${status}`,
    noticeId: 'OP00312345',
    title: 'Consulting services for road maintenance',
    countries: ['Uzbekistan'],
    layers: ['L1', 'L2'],
    status,
    model: null,
    requirements: 3,
    expertPositions: 0,
    costUsd: 0.0123,
    durationMs: status === 'running' ? null : 4200,
    error: null,
    createdAt: '2026-09-24T09:59:00Z',
  };
}

const idle = { recentRuns: [run('ok'), run('failed')] };
const busy = { recentRuns: [run('ok'), run('running')] };

describe('complianceRefreshInterval', () => {
  it('stops polling while auto-refresh is paused, even with a run in flight', () => {
    expect(complianceRefreshInterval({ enabled: false, data: busy, fastUntil: 0, now: NOW })).toBe(
      false,
    );
    expect(
      complianceRefreshInterval({ enabled: false, data: idle, fastUntil: NOW + 1, now: NOW }),
    ).toBe(false);
  });

  it('polls fast while any recent run is running', () => {
    expect(complianceRefreshInterval({ enabled: true, data: busy, fastUntil: 0, now: NOW })).toBe(
      COMPLIANCE_REFRESH.fast,
    );
  });

  it('polls fast right after a trigger, before its run shows up', () => {
    const fastUntil = NOW + COMPLIANCE_REFRESH.afterTrigger;
    expect(complianceRefreshInterval({ enabled: true, data: idle, fastUntil, now: NOW })).toBe(
      COMPLIANCE_REFRESH.fast,
    );
    expect(complianceRefreshInterval({ enabled: true, data: undefined, fastUntil, now: NOW })).toBe(
      COMPLIANCE_REFRESH.fast,
    );
  });

  it('falls back to the slow rate once the trigger window has passed and nothing runs', () => {
    expect(complianceRefreshInterval({ enabled: true, data: idle, fastUntil: NOW, now: NOW })).toBe(
      COMPLIANCE_REFRESH.slow,
    );
    expect(
      complianceRefreshInterval({ enabled: true, data: idle, fastUntil: NOW - 1, now: NOW }),
    ).toBe(COMPLIANCE_REFRESH.slow);
  });

  it('polls at the slow rate before the first answer when nothing was triggered', () => {
    expect(
      complianceRefreshInterval({ enabled: true, data: undefined, fastUntil: 0, now: NOW }),
    ).toBe(COMPLIANCE_REFRESH.slow);
  });

  it('keeps the fast rate strictly faster than the slow one', () => {
    expect(COMPLIANCE_REFRESH.fast).toBeLessThan(COMPLIANCE_REFRESH.slow);
  });
});

describe('hasRunningRun', () => {
  it('is true only when a run is still running', () => {
    expect(hasRunningRun(busy)).toBe(true);
    expect(hasRunningRun(idle)).toBe(false);
    expect(hasRunningRun({ recentRuns: [] })).toBe(false);
  });
});
