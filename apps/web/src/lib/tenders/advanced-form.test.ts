import { describe, expect, it } from 'vitest';

import {
  countAdvancedFilters,
  EMPTY_ADVANCED,
  hasAdvancedFilters,
  readAdvancedForm,
} from './advanced-form';
import { picksFromQuery, type AdvancedPicks } from './advanced-picks';
import { EMPTY_TENDER_QUERY } from './filters';

const NO_PICKS = picksFromQuery(EMPTY_TENDER_QUERY);

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    data.set(name, value);
  }
  return data;
}

describe('readAdvancedForm', () => {
  it('reads the project filters, trimming text and whole-dollar amounts', () => {
    const result = readAdvancedForm(
      form({
        projectTeamLead: '  Mohini Kak ',
        projectAgency: 'Ministry of Water',
        projectStatus: 'Active',
        projectAmountMin: '1 000 000',
        projectAmountMax: '25,000,000',
        hasProject: 'on',
        hasDeadline: 'on',
      }),
      NO_PICKS,
    );
    expect(result.ok).toBe(true);
    expect(result.ok && result.patch).toMatchObject({
      projectTeamLead: 'Mohini Kak',
      projectAgency: 'Ministry of Water',
      projectStatus: 'Active',
      projectAmountMin: 1_000_000,
      projectAmountMax: 25_000_000,
      hasProject: true,
      hasDeadline: true,
      hasDocuments: undefined,
    });
  });

  it('reads the dates, the modification date included', () => {
    const result = readAdvancedForm(
      form({ modifiedFrom: '2026-09-01', publishedFrom: '2026-08-01', publishedTo: '' }),
      NO_PICKS,
    );
    expect(result.ok && result.patch).toMatchObject({
      modifiedFrom: '2026-09-01',
      publishedFrom: '2026-08-01',
      publishedTo: undefined,
    });
  });

  it('takes the pickers as staged, writing a match mode only when it is ALL', () => {
    const picks: AdvancedPicks = {
      ...NO_PICKS,
      countryGroup: 'cis_plus',
      country: ['Uzbekistan', 'Tajikistan'],
      countryMatch: 'all',
      sector: ['energy'],
      sectorMatch: 'any',
      category: ['supply', 'construction'],
      source: ['adb'],
      status: ['pipeline', 'open'],
      eligibility: 'individual',
      language: ['English'],
      authority: ['Ministry of Energy'],
      budgetMin: 50_000,
    };
    const result = readAdvancedForm(form({}), picks);
    expect(result.ok && result.patch).toMatchObject({
      countryGroup: 'cis_plus',
      country: ['Uzbekistan', 'Tajikistan'],
      countryMatch: 'all',
      sectorMatch: undefined,
      category: ['supply', 'construction'],
      source: ['adb'],
      status: ['pipeline', 'open'],
      eligibility: 'individual',
      language: ['English'],
      authority: ['Ministry of Energy'],
      budgetMin: 50_000,
      budgetMax: undefined,
    });
  });

  it('ignores a project status it does not offer', () => {
    const result = readAdvancedForm(form({ projectStatus: 'Imaginary' }), NO_PICKS);
    expect(result.ok && result.patch.projectStatus).toBeUndefined();
  });

  it('names the first problem instead of applying a broken form', () => {
    expect(
      readAdvancedForm(form({ deadlineFrom: '2026-10-10', deadlineTo: '2026-10-01' }), NO_PICKS),
    ).toEqual({ ok: false, error: 'range' });
    expect(
      readAdvancedForm(form({ publishedFrom: '2026-10-10', publishedTo: '2026-10-01' }), NO_PICKS),
    ).toEqual({ ok: false, error: 'range' });
    expect(readAdvancedForm(form({ projectId: 'P 12' }), NO_PICKS)).toEqual({
      ok: false,
      error: 'project',
    });
    expect(readAdvancedForm(form({ projectAmountMin: '1.5m' }), NO_PICKS)).toEqual({
      ok: false,
      error: 'amount',
    });
    expect(
      readAdvancedForm(form({ projectAmountMin: '500', projectAmountMax: '100' }), NO_PICKS),
    ).toEqual({ ok: false, error: 'amount' });
  });
});

describe('hasAdvancedFilters', () => {
  it('opens the panel for a filter only it sets, not for the ones the sidebar shares', () => {
    expect(hasAdvancedFilters(EMPTY_TENDER_QUERY)).toBe(false);
    expect(hasAdvancedFilters({ ...EMPTY_TENDER_QUERY, projectAgency: 'Ministry' })).toBe(true);
    expect(hasAdvancedFilters({ ...EMPTY_TENDER_QUERY, status: ['open'] })).toBe(true);
    expect(hasAdvancedFilters({ ...EMPTY_TENDER_QUERY, budgetMax: 1_000_000 })).toBe(true);
    expect(hasAdvancedFilters({ ...EMPTY_TENDER_QUERY, country: ['Uzbekistan'] })).toBe(false);
    expect(hasAdvancedFilters({ ...EMPTY_TENDER_QUERY, ...EMPTY_ADVANCED })).toBe(false);
  });

  it('counts each set filter once, whatever its number of values', () => {
    expect(
      countAdvancedFilters({
        ...EMPTY_TENDER_QUERY,
        status: ['open', 'closed'],
        language: ['English'],
        eligibility: 'organisation',
      }),
    ).toBe(3);
  });
});

describe('EMPTY_ADVANCED', () => {
  it('clears everything the panel shows and leaves the search and view alone', () => {
    const query = {
      ...EMPTY_TENDER_QUERY,
      q: 'road',
      view: 'forecasting' as const,
      stage: ['open' as const],
      country: ['Uzbekistan'],
      authority: ['Ministry of Energy'],
      budgetMin: 10_000,
    };
    expect({ ...query, ...EMPTY_ADVANCED }).toMatchObject({
      q: 'road',
      view: 'forecasting',
      stage: ['open'],
      country: [],
      authority: [],
      budgetMin: undefined,
    });
  });
});
