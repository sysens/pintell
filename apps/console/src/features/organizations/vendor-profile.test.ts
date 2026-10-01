import type { VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { collectionEntries, declaredCounts, scalarEntries, showValue } from './vendor-profile';

const PROFILE: VendorCapability = {
  scalars: {
    annual_turnover_avg: { amount: 2_500_000, currency: 'USD' },
    general_experience_years: 12,
    not_debarred: false,
    local_presence: null,
    iso_9001: true,
  },
  collections: {
    contracts: [{ description: 'Road design', completed_year: 2021, value: null }],
    experts: [],
    vehicles: [{ plate: '01A123', owned: true }],
  },
};

describe('declared profile layout', () => {
  it('lists every editor field in order, each declared or not', () => {
    const { fields } = scalarEntries(PROFILE, 'company');
    expect(fields.map((entry) => entry.key)).toEqual([
      'annual_turnover_avg',
      'liquid_assets',
      'bid_security',
      'general_experience_years',
      'audited_financial_statements_years',
      'legal_registration',
      'not_debarred',
      'pending_litigation',
      'local_presence',
    ]);
    const declared = Object.fromEntries(fields.map((entry) => [entry.key, entry.value]));
    expect(declared.annual_turnover_avg).toEqual({
      type: 'money',
      amount: 2_500_000,
      currency: 'USD',
    });
    // "No" is a declaration; a stored null is not.
    expect(declared.not_debarred).toEqual({ type: 'flag', value: false });
    expect(declared.local_presence).toBeNull();
    expect(declared.liquid_assets).toBeNull();
  });

  it('keeps values the editor no longer offers instead of hiding them', () => {
    expect(scalarEntries(PROFILE, 'company').others).toEqual([
      { key: 'iso_9001', kind: null, value: { type: 'flag', value: true } },
    ]);
  });

  it('gives each collection its explicit state, unknown entities included', () => {
    const entries = collectionEntries(PROFILE, 'company');
    expect(entries.map((entry) => [entry.entity, entry.state])).toEqual([
      ['contracts', 'rows'],
      ['experts', 'none'],
      ['certificates', 'undeclared'],
      ['equipment', 'undeclared'],
      ['vehicles', 'rows'],
    ]);
    expect(entries.at(-1)?.fields).toEqual([
      { key: 'plate', kind: null },
      { key: 'owned', kind: null },
    ]);
  });

  it('counts declarations against the editor only', () => {
    expect(declaredCounts(PROFILE, 'company')).toEqual({
      values: 3,
      valueTotal: 9,
      collections: 2,
      collectionTotal: 4,
    });
    expect(declaredCounts({ scalars: {}, collections: {} }, 'company')).toMatchObject({
      values: 0,
      collections: 0,
    });
  });

  it('prints a year without grouping and treats blank text as not declared', () => {
    expect(showValue(2021, 'year')).toEqual({ type: 'year', value: 2021 });
    expect(showValue(2021, 'number')).toEqual({ type: 'number', value: 2021 });
    expect(showValue('   ', 'text')).toBeNull();
    expect(showValue(undefined, 'text')).toBeNull();
  });
});

describe('declared expert profile layout', () => {
  const EXPERT: VendorCapability = {
    scalars: { academic_degree_level: 3, general_experience_years: 15, liquid_assets: null },
    collections: {
      languages: [{ language: 'Russian', proficiency: 'native' }],
      assignments: [],
      contracts: [{ description: 'From before', completed_year: 2019 }],
    },
  };

  it('lists the expert editor’s fields and collections, not the company’s', () => {
    const { fields, others } = scalarEntries(EXPERT, 'expert');
    expect(fields.map((entry) => entry.key)).toEqual([
      'general_experience_years',
      'not_debarred',
      'academic_degree_level',
      'professional_certification',
      'professional_license',
      'no_conflict_of_interest',
    ]);
    expect(others).toEqual([]);
    const entries = collectionEntries(EXPERT, 'expert');
    expect(entries.map((entry) => [entry.entity, entry.state])).toEqual([
      ['certificates', 'undeclared'],
      ['languages', 'rows'],
      ['assignments', 'none'],
      ['education', 'undeclared'],
      ['contracts', 'rows'],
    ]);
    // A company collection stored earlier keeps its own fields and kinds.
    expect(entries.at(-1)?.fields.find((field) => field.key === 'completed_year')?.kind).toBe(
      'year',
    );
  });

  it('counts an expert’s declarations against the expert editor', () => {
    expect(declaredCounts(EXPERT, 'expert')).toEqual({
      values: 2,
      valueTotal: 6,
      collections: 2,
      collectionTotal: 4,
    });
  });
});
