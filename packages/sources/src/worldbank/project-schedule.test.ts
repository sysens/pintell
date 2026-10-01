import { describe, expect, it } from 'vitest';

import {
  type ProjectScheduleState,
  linkableProjectId,
  projectRefFor,
  projectRetryDelayMs,
  recordProjectAttempt,
  selectPendingProjects,
} from './project-schedule.js';

const SETTINGS = { retryBaseMinutes: 60, retryMaxDays: 7 };
const NOW = new Date('2026-09-24T12:00:00Z');
const DAY = 86_400_000;
const options = { limit: 5, now: NOW, refreshDays: 14 };

function mirrored(
  projectId: string,
  overrides: Partial<ProjectScheduleState> = {},
): ProjectScheduleState {
  return { projectId, errorCount: 0, nextRetryAt: null, fetchedAt: NOW, ...overrides };
}

describe('project retry backoff', () => {
  it('doubles from the base with each consecutive failure', () => {
    expect(projectRetryDelayMs(1, SETTINGS)).toBe(60 * 60_000);
    expect(projectRetryDelayMs(2, SETTINGS)).toBe(120 * 60_000);
    expect(projectRetryDelayMs(3, SETTINGS)).toBeGreaterThan(projectRetryDelayMs(2, SETTINGS));
  });

  it('is capped, whatever the failure count', () => {
    // An unclamped 2^500 would overflow into a date no column can hold.
    expect(projectRetryDelayMs(500, SETTINGS)).toBe(7 * DAY);
  });

  it('arms the backoff on failure and clears it on success', () => {
    const failed = recordProjectAttempt(0, 'upstream 503', NOW, SETTINGS);
    expect(failed).toMatchObject({ errorCount: 1, lastError: 'upstream 503', attemptedAt: NOW });
    expect(failed.nextRetryAt?.getTime()).toBe(NOW.getTime() + 60 * 60_000);

    expect(recordProjectAttempt(3, null, NOW, SETTINGS)).toEqual({
      attemptedAt: NOW,
      errorCount: 0,
      nextRetryAt: null,
      lastError: '',
    });
  });
});

describe('selectPendingProjects', () => {
  it('puts never-mirrored projects first', () => {
    const pending = selectPendingProjects(['P000001', 'P000002'], [mirrored('P000001')], options);
    expect(pending.new).toEqual(['P000002']);
    expect(pending.ids[0]).toBe('P000002');
  });

  it('leaves fresh profiles alone', () => {
    expect(selectPendingProjects(['P000001'], [mirrored('P000001')], options).ids).toEqual([]);
  });

  it('refetches stale profiles, oldest (and never fetched) first', () => {
    const pending = selectPendingProjects(
      [],
      [
        mirrored('P000001', { fetchedAt: new Date(NOW.getTime() - 15 * DAY) }),
        mirrored('P000002', { fetchedAt: new Date(NOW.getTime() - 44 * DAY) }),
        mirrored('P000003'),
        mirrored('P000004', { fetchedAt: null }),
      ],
      options,
    );
    expect(pending.stale).toEqual(['P000004', 'P000002', 'P000001']);
  });

  it('retries a failed profile only after its backoff has elapsed', () => {
    const waiting = mirrored('P000001', {
      errorCount: 2,
      fetchedAt: null,
      nextRetryAt: new Date(NOW.getTime() + 3_600_000),
    });
    expect(selectPendingProjects([], [waiting], options).retry).toEqual([]);

    const due = { ...waiting, nextRetryAt: new Date(NOW.getTime() - 60_000) };
    expect(selectPendingProjects([], [due], options).retry).toEqual(['P000001']);
  });

  it('ranks new over retries over staleness within the limit', () => {
    const retry = mirrored('P000001', { errorCount: 1, nextRetryAt: new Date(NOW.getTime() - 1) });
    const stale = mirrored('P000002', { fetchedAt: new Date(NOW.getTime() - 15 * DAY) });

    expect(
      selectPendingProjects(['P000009'], [retry, stale], { ...options, limit: 1 }).ids,
    ).toEqual(['P000009']);
    expect(selectPendingProjects([], [retry, stale], { ...options, limit: 1 }).ids).toEqual([
      'P000001',
    ]);
  });

  it('ignores blank and duplicate candidates', () => {
    expect(selectPendingProjects(['', 'P000001', 'P000001', null], [], options).new).toEqual([
      'P000001',
    ]);
  });
});

describe('notice → project links', () => {
  it('only World Bank project ids reach the project mirror', () => {
    // An ADB number fed to the World Bank API fails, then retries on a widening
    // backoff for as long as the notice stays open.
    expect(linkableProjectId({ source: 'worldbank', projectId: 'P123456' })).toBe('P123456');
    expect(linkableProjectId({ source: 'adb', projectId: '58377-001' })).toBeNull();
    expect(linkableProjectId({ source: 'ebrd', projectId: '55401' })).toBeNull();
    expect(linkableProjectId({ source: 'worldbank', projectId: ' ' })).toBeNull();
  });

  it('links a notice to its project only once the project is mirrored — never a dangling key', () => {
    const notice = { source: 'worldbank', projectId: 'P167598' } as const;
    expect(projectRefFor(notice, new Set())).toBeNull();
    expect(projectRefFor(notice, new Set(['P167598']))).toBe('P167598');
    expect(
      projectRefFor({ source: 'worldbank', projectId: 'P999999' }, new Set(['P167598'])),
    ).toBeNull();
  });
});
