import { describe, expect, it } from 'vitest';

import type { SourceNotice, StoredListingState } from '../types.js';
import { mapWorldBankNotice } from '../worldbank/notice-mapper.js';
import {
  countryCorrection,
  decideDetailFetch,
  planUpserts,
  recordUpsertPlan,
  sectorCorrection,
} from './decisions.js';
import { createRunStats } from './run-stats.js';

const NOW = new Date('2026-09-24T12:00:00Z');
const policy = { now: NOW, refreshDays: 7, readerSince: null, staleBudget: 20, refreshAll: false };

function stored(overrides: Partial<StoredListingState> = {}): StoredListingState {
  return {
    listingHash: 'h1',
    detailFetchedAt: new Date('2026-09-23T12:00:00Z'),
    country: 'Vanuatu',
    countries: ['Vanuatu'],
    sectorLabels: ['Education', 'Energy'],
    ...overrides,
  };
}

function notice(id: string, description = 'first'): SourceNotice {
  const outcome = mapWorldBankNotice(
    { id, bid_description: description },
    { noticeDetailUrlTemplate: 'https://example.org/{id}' },
  );
  if (!outcome.ok) {
    throw new Error(outcome.issue.reason);
  }
  return outcome.notice;
}

describe('decideDetailFetch', () => {
  it('reads a new notice and one whose listing row moved', () => {
    expect(decideDetailFetch('h1', undefined, policy)).toEqual({ fetch: true, reason: 'new' });
    expect(decideDetailFetch('h2', stored(), policy)).toEqual({ fetch: true, reason: 'changed' });
  });

  it('leaves an unchanged, fresh row unread', () => {
    expect(decideDetailFetch('h1', stored(), policy)).toEqual({ fetch: false });
  });

  it('re-reads an unchanged row once its detail is stale', () => {
    const old = stored({ detailFetchedAt: new Date('2026-09-10T00:00:00Z') });
    expect(decideDetailFetch('h1', old, policy)).toEqual({ fetch: true, reason: 'stale' });
    expect(decideDetailFetch('h1', stored({ detailFetchedAt: null }), policy)).toEqual({
      fetch: true,
      reason: 'stale',
    });
  });

  it('re-reads a fresh row read before the current reader shipped', () => {
    // Read on 09-23 (fresh by age), but the reader learned the ToR files on 09-24 00:00.
    const since = { ...policy, readerSince: new Date('2026-09-24T00:00:00Z') };
    expect(decideDetailFetch('h1', stored(), since)).toEqual({ fetch: true, reason: 'stale' });
    const after = stored({ detailFetchedAt: new Date('2026-09-24T06:00:00Z') });
    expect(decideDetailFetch('h1', after, since)).toEqual({ fetch: false });
  });

  it('leaves stale rows for the next run once the budget is spent', () => {
    const old = stored({ detailFetchedAt: new Date('2026-09-10T00:00:00Z') });
    expect(decideDetailFetch('h1', old, { ...policy, staleBudget: 0 })).toEqual({ fetch: false });
    // New and moved rows are never held back.
    expect(decideDetailFetch('h1', undefined, { ...policy, staleBudget: 0 })).toEqual({
      fetch: true,
      reason: 'new',
    });
  });

  it('re-reads everything when forced (the repair path after a mapping change)', () => {
    expect(decideDetailFetch('h1', stored(), { ...policy, refreshAll: true })).toEqual({
      fetch: true,
      reason: 'forced',
    });
  });
});

describe('planUpserts', () => {
  it('creates new notices', () => {
    const plan = planUpserts([notice('A'), notice('B')], new Map());
    expect(plan.create.map((item) => item.id)).toEqual(['A', 'B']);
  });

  it('writes nothing on a second identical run', () => {
    const plan = planUpserts([notice('A')], new Map([['A', notice('A').contentHash]]));
    expect(plan).toEqual({ create: [], update: [], unchangedIds: ['A'] });
  });

  it('updates a notice whose payload changed', () => {
    const changed = notice('A', 'Updated description');
    const plan = planUpserts([changed], new Map([['A', notice('A').contentHash]]));
    expect(plan.update).toEqual([changed]);
  });

  it('collapses duplicate ids within a page, last copy wins', () => {
    const plan = planUpserts([notice('A', 'first'), notice('A', 'last')], new Map());
    expect(plan.create).toHaveLength(1);
    expect(plan.create[0]?.description).toBe('last');
  });

  it('counts the plan into the run record', () => {
    const stats = createRunStats('worldbank');
    recordUpsertPlan(stats, { create: [notice('A')], update: [], unchangedIds: ['B', 'C'] });
    expect(stats).toMatchObject({ created: 1, updated: 0, unchanged: 2 });
  });
});

describe('countryCorrection', () => {
  it('is null when the stored placement already agrees', () => {
    expect(
      countryCorrection('ADB-1', { country: 'Vanuatu', countries: ['Vanuatu'] }, stored()),
    ).toBe(null);
  });

  it('moves a notice the filter re-filed, without a detail read', () => {
    expect(
      countryCorrection(
        'ADB-1',
        { country: 'Uzbekistan', countries: ['Papua New Guinea', 'Uzbekistan'] },
        stored(),
      ),
    ).toEqual({
      id: 'ADB-1',
      country: 'Uzbekistan',
      countries: ['Papua New Guinea', 'Uzbekistan'],
    });
  });
});

describe('sectorCorrection', () => {
  it('is null when the stored labels agree, whatever their order', () => {
    expect(
      sectorCorrection('ADB-1', ['Energy', 'Education'], ['energy', 'education'], stored()),
    ).toBe(null);
  });

  it('re-files a notice the sector filter moved, keys and labels together', () => {
    expect(sectorCorrection('ADB-1', ['Finance'], ['finance'], stored())).toEqual({
      id: 'ADB-1',
      sectorLabels: ['Finance'],
      sectors: ['finance'],
    });
  });
});
