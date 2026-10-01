import { describe, expect, it } from 'vitest';

import { tenderFilterChips, type ChipLabeler } from './filter-chips';
import { EMPTY_TENDER_QUERY, updateTenderQuery } from './filters';

const labeler: ChipLabeler = {
  group: (key) => key,
  value: (key, value) => `${key}=${value}`,
  flag: (key, value) => `${key}:${String(value)}`,
  selected: (count) => `${String(count)} selected`,
};

describe('tenderFilterChips for the advanced filters', () => {
  const query = updateTenderQuery(EMPTY_TENDER_QUERY, {
    focus: false,
    country: ['Uzbekistan'],
    countryMatch: 'all',
    sector: ['energy', 'health'],
    sectorMatch: 'all',
    status: ['pipeline', 'open'],
    eligibility: 'organisation',
    language: ['English'],
    authority: ['Ministry of Energy'],
    modifiedFrom: '2026-09-01',
    budgetMin: 50_000,
    budgetMax: 2_000_000,
  });
  const chips = tenderFilterChips(query, labeler);
  const chip = (id: string) => chips.find((item) => item.id === id);

  it('shows one chip per value of each new list filter', () => {
    expect(chip('status:pipeline')).toMatchObject({ group: 'status', label: 'status=pipeline' });
    const withoutOpen = chip('status:open')?.href ?? '';
    expect(withoutOpen).toContain('status=pipeline');
    expect(withoutOpen).not.toContain('status=open');
    expect(withoutOpen).toContain('authority=Ministry%20of%20Energy');
    expect(chip('language:English')).toMatchObject({ label: 'language=English' });
    expect(chip('authority:Ministry of Energy')?.href).not.toContain('authority=');
  });

  it('shows one chip per scalar, each removing only itself', () => {
    for (const id of [
      'countryMatch',
      'sectorMatch',
      'eligibility',
      'modifiedFrom',
      'budgetMin',
      'budgetMax',
    ]) {
      const found = chip(id);
      expect(found, id).toBeDefined();
      expect(found?.href, id).not.toContain(`${id}=`);
      expect(found?.href, id).toContain('status=pipeline');
    }
    expect(chip('budgetMin')?.label).toBe('budgetMin=50000');
  });

  it('drops the match chip with the last value it applies to', () => {
    const href = chip('country:Uzbekistan')?.href ?? '';
    expect(href).not.toContain('country=');
    expect(href).not.toContain('countryMatch=');
  });
});
