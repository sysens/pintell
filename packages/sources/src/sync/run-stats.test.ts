import { describe, expect, it } from 'vitest';

import type { SourceNotice } from '../types.js';
import { mapWorldBankNotice } from '../worldbank/notice-mapper.js';
import {
  MAX_RECORDED_ERRORS,
  createRunStats,
  mergeRunStats,
  recordRunError,
  resolveRunStatus,
} from './run-stats.js';
import { createScopeFilter, splitByScope } from './scope.js';

describe('resolveRunStatus', () => {
  it('is success when every page came back', () => {
    const stats = createRunStats('worldbank', 2);
    stats.pagesFetched = 2;
    expect(resolveRunStatus(stats)).toBe('success');
  });

  it('is partial, not failed, when one page of several failed', () => {
    const stats = createRunStats('worldbank', 3);
    stats.pagesFetched = 2;
    stats.pagesFailed = 1;
    expect(resolveRunStatus(stats)).toBe('partial');
  });

  it('is failed when nothing at all could be fetched', () => {
    const stats = createRunStats('worldbank', 2);
    stats.pagesFailed = 2;
    expect(resolveRunStatus(stats)).toBe('failed');
  });

  it('is partial when a detail page or the ADB country filter failed', () => {
    const detail = createRunStats('ebrd', 1);
    detail.pagesFetched = 1;
    detail.detailsFailed = 1;
    expect(resolveRunStatus(detail)).toBe('partial');

    const filter = createRunStats('adb', 1);
    filter.pagesFetched = 1;
    filter.countryFilterFailed = true;
    expect(resolveRunStatus(filter)).toBe('partial');

    const sectors = createRunStats('adb', 1);
    sectors.pagesFetched = 1;
    sectors.sectorFilterFailed = true;
    expect(resolveRunStatus(sectors)).toBe('partial');

    const file = createRunStats('adb', 1);
    file.pagesFetched = 1;
    file.filesFailed = 1;
    expect(resolveRunStatus(file)).toBe('partial');
  });

  it('is failed when the run aborted', () => {
    const stats = createRunStats('adb', 1);
    stats.pagesFetched = 1;
    stats.aborted = true;
    expect(resolveRunStatus(stats)).toBe('failed');
  });
});

describe('error bookkeeping', () => {
  it('keeps the audit row small but counts every error', () => {
    const stats = createRunStats('worldbank');
    for (let index = 0; index < MAX_RECORDED_ERRORS + 5; index += 1) {
      recordRunError(stats, `error ${index}`);
    }
    expect(stats.errors).toHaveLength(MAX_RECORDED_ERRORS);
    expect(stats.errorCount).toBe(MAX_RECORDED_ERRORS + 5);
  });

  it('folds per-country runs into one record, errors labelled by country', () => {
    const combined = createRunStats('worldbank');
    const part = createRunStats('worldbank', 2);
    part.pagesFetched = 1;
    part.pagesFailed = 1;
    part.created = 3;
    part.outOfScope = 2;
    recordRunError(part, 'upstream 503');

    mergeRunStats(combined, part, 'Uzbekistan');
    mergeRunStats(combined, part, 'Armenia');

    expect(combined).toMatchObject({ pagesRequested: 4, created: 6, outOfScope: 4, errorCount: 2 });
    expect(combined.errors).toEqual(['Uzbekistan: upstream 503', 'Armenia: upstream 503']);
    expect(resolveRunStatus(combined)).toBe('partial');
  });
});

describe('ingest scope gate', () => {
  const notices = [
    ['OP-IN', 'Uzbekistan'],
    ['OP-KG', 'Kyrgyzstan'],
    ['OP-OUT', 'Bangladesh'],
  ].flatMap(([id = '', country = '']): SourceNotice[] => {
    const outcome = mapWorldBankNotice(
      { id, project_ctry_name: country },
      { noticeDetailUrlTemplate: 'https://example.org/{id}' },
    );
    return outcome.ok ? [outcome.notice] : [];
  });
  const aliases: Readonly<Record<string, string>> = { Kyrgyzstan: 'Kyrgyz Republic' };
  const canonicalCountry = (name: string): string => aliases[name] ?? name;
  const focus = new Set(['Uzbekistan', 'Kyrgyz Republic']);

  it('declines out-of-scope countries and counts them apart', () => {
    const scope = createScopeFilter({ focusOnly: true, focusCountries: focus, canonicalCountry });
    const { inScope, outOfScope } = splitByScope(notices, scope);
    // "Kyrgyzstan" and "Kyrgyz Republic" are one country upstream.
    expect(inScope.map((notice) => notice.id)).toEqual(['OP-IN', 'OP-KG']);
    expect(outOfScope).toBe(1);
  });

  it('keeps everything when the gate is off', () => {
    const scope = createScopeFilter({ focusOnly: false, focusCountries: focus, canonicalCountry });
    expect(splitByScope(notices, scope).outOfScope).toBe(0);
  });

  it('widens rather than empties the mirror when the focus group is unknown', () => {
    const scope = createScopeFilter({
      focusOnly: true,
      focusCountries: new Set(),
      canonicalCountry,
    });
    expect(scope.widened).toBe(true);
    expect(splitByScope(notices, scope).inScope).toHaveLength(3);
  });
});
