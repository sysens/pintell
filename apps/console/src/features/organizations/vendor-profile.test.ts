import type { VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  collectionEntries,
  declaredCounts,
  scalarEntries,
  scalarSections,
  showValue,
} from './vendor-profile';

const PROFILE: VendorCapability = {
  scalars: {
    // Computed from yearly turnover rows now: an older value, shown with the others.
    annual_turnover_avg: { amount: 2_500_000, currency: 'USD' },
    ownership_type: 'state_majority',
    core_business: ['design_institute', 'supervision'],
    date_established: '2009-04-12',
    not_debarred: false,
    local_presence: null,
    iso_9001: true,
  },
  collections: {
    contracts: [
      { title: 'Road design', completed_year: 2021, firm_role: 'jv_lead', evidence_ids: ['d1'] },
    ],
    experts: [],
    vehicles: [{ plate: '01A123', owned: true }],
  },
  evidence: { date_established: ['d1', 'd2'] },
};

describe('declared profile layout', () => {
  it('lists every editor field in order, each declared or not', () => {
    const { fields } = scalarEntries(PROFILE, 'company');
    expect(fields.map((entry) => entry.key)).toEqual([
      'legal_name_latin',
      'legal_name_cyrillic',
      'legal_name_english',
      'former_names',
      'name_aliases',
      'country_of_incorporation',
      'date_established',
      'registration_number',
      'ownership_type',
      'state_share_pct',
      'core_business',
      'legal_registration',
      'local_presence',
      'liquid_assets',
      'bid_security',
      'fiscal_year_end',
      'staff_total',
      'staff_as_of',
      'working_languages',
      'not_debarred',
      'no_ongoing_sanction_proceedings',
      'no_conflict_of_interest',
      'pending_litigation',
      'government_relationships_declared',
      'declaration_signed_by_role',
      'declaration_signed_at',
    ]);
    const declared = Object.fromEntries(fields.map((entry) => [entry.key, entry.value]));
    expect(declared.ownership_type).toEqual({
      type: 'codes',
      vocabulary: 'ownership_types',
      codes: ['state_majority'],
    });
    expect(declared.core_business).toEqual({
      type: 'codes',
      vocabulary: 'core_business_types',
      codes: ['design_institute', 'supervision'],
    });
    expect(declared.date_established).toEqual({ type: 'date', value: '2009-04-12' });
    // "No" is a declaration; a stored null is not.
    expect(declared.not_debarred).toEqual({ type: 'flag', value: false });
    expect(declared.local_presence).toBeNull();
    expect(declared.liquid_assets).toBeNull();
    expect(fields.find((entry) => entry.key === 'date_established')?.evidence).toBe(2);
  });

  it('groups a company’s values by M3 section', () => {
    const { fields } = scalarEntries(PROFILE, 'company');
    expect(scalarSections(fields).map((group) => [group.section, group.fields.length])).toEqual([
      ['legal', 13],
      ['financials', 3],
      ['staff', 2],
      ['integrity', 7],
      ['languages', 1],
    ]);
  });

  it('keeps values the editor no longer offers instead of hiding them', () => {
    expect(scalarEntries(PROFILE, 'company').others).toEqual([
      {
        key: 'annual_turnover_avg',
        kind: null,
        value: { type: 'money', amount: 2_500_000, currency: 'USD' },
        section: null,
        evidence: 0,
      },
      {
        key: 'iso_9001',
        kind: null,
        value: { type: 'flag', value: true },
        section: null,
        evidence: 0,
      },
    ]);
  });

  it('gives each collection its explicit state, unknown entities included', () => {
    const entries = collectionEntries(PROFILE, 'company');
    expect(entries.map((entry) => [entry.entity, entry.state])).toEqual([
      ['contracts', 'rows'],
      ['turnover', 'undeclared'],
      ['registrations', 'undeclared'],
      ['staff', 'undeclared'],
      ['certificates', 'undeclared'],
      ['equipment', 'undeclared'],
      ['conflict_sources', 'undeclared'],
      ['experts', 'none'],
      ['vehicles', 'rows'],
    ]);
    expect(entries.at(-1)?.fields).toEqual([
      { key: 'plate', kind: null },
      { key: 'owned', kind: null },
    ]);
  });

  it('counts declarations against the editor only', () => {
    expect(declaredCounts(PROFILE, 'company')).toEqual({
      values: 4,
      valueTotal: 26,
      collections: 1,
      collectionTotal: 7,
    });
    expect(declaredCounts({ scalars: {}, collections: {} }, 'company')).toMatchObject({
      values: 0,
      collections: 0,
    });
  });

  it('prints years, dates, codes and evidence by kind, and blank text as not declared', () => {
    expect(showValue(2021, 'year')).toEqual({ type: 'year', value: 2021 });
    expect(showValue(2021, 'number')).toEqual({ type: 'number', value: 2021 });
    expect(showValue('   ', 'text')).toBeNull();
    expect(showValue(undefined, 'text')).toBeNull();
    expect(showValue('jv_lead', 'code', 'firm_roles')).toEqual({
      type: 'codes',
      vocabulary: 'firm_roles',
      codes: ['jv_lead'],
    });
    expect(showValue(['d1', 'd2'], 'evidence')).toEqual({ type: 'documents', count: 2 });
    expect(showValue(['Navoiy Loyiha', 'NLI'], 'texts')).toEqual({
      type: 'text',
      text: 'Navoiy Loyiha, NLI',
    });
    expect(showValue('12-31', 'date')).toEqual({ type: 'text', text: '12-31' });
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
      'no_conflict_of_interest',
      'academic_degree_level',
      'professional_certification',
      'nationality',
      'professional_license',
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
      valueTotal: 7,
      collections: 2,
      collectionTotal: 4,
    });
  });
});
