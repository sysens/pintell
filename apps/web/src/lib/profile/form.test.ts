import type { VendorProfile } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { emptyRow, fieldIssue, profileFormSchema, toFormValues, toProfileInput } from './form';

const STORED: VendorProfile = {
  organizationId: 'org_1',
  name: 'Samarkand Roads LLC',
  kind: 'contractor',
  country: 'Uzbekistan',
  sectors: ['construction'],
  countries: ['Uzbekistan', 'Tajikistan'],
  capability: {
    scalars: {
      annual_turnover_avg: { amount: 2_500_000, currency: 'USD' },
      not_debarred: false,
      legacy_key_kept: 'kept as is',
    },
    collections: {
      contracts: [
        {
          description: 'Road rehabilitation',
          value: { amount: 800_000, currency: 'EUR' },
          completed_year: 2023,
        },
      ],
      equipment: [],
    },
  },
  updatedAt: '2026-09-20T08:00:00Z',
};

const schema = profileFormSchema(2026, 'company');

describe('profile form: collections in three explicit states', () => {
  it('reads an absent collection as not declared, [] as declared none, and rows as rows', () => {
    const values = toFormValues(STORED, 'company');
    expect(values.collections.experts?.state).toBe('undeclared');
    expect(values.collections.equipment).toEqual({ state: 'none', rows: [] });
    expect(values.collections.contracts?.state).toBe('rows');
    expect(values.collections.contracts?.rows[0]?.value).toEqual({
      value: '800000',
      currency: 'EUR',
    });
  });

  it('writes the three states back: key left out, [] and records', () => {
    const values = toFormValues(STORED, 'company');
    const input = toProfileInput(values, STORED, 'company');
    expect('experts' in input.capability.collections).toBe(false);
    expect(input.capability.collections.equipment).toEqual([]);
    expect(input.capability.collections.contracts).toEqual([
      {
        description: 'Road rehabilitation',
        value: { amount: 800_000, currency: 'EUR' },
        completed_year: 2023,
      },
    ]);
  });

  it('keeps a stored "no" as no, leaves unanswered flags out and keeps keys the editor does not show', () => {
    const values = toFormValues(STORED, 'company');
    expect(values.scalars.not_debarred).toEqual({ value: 'no', currency: '' });
    expect(values.scalars.legal_registration).toEqual({ value: '', currency: '' });
    const input = toProfileInput(values, STORED, 'company');
    expect(input.capability.scalars.not_debarred).toBe(false);
    expect('legal_registration' in input.capability.scalars).toBe(false);
    expect(input.capability.scalars.legacy_key_kept).toBe('kept as is');
  });

  it('refuses the rows state without any row', () => {
    const values = toFormValues(STORED, 'company');
    const result = schema.safeParse({
      ...values,
      collections: { ...values.collections, experts: { state: 'rows', rows: [] } },
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['collections', 'experts', 'state']);
  });

  it('accepts a new row once filled, dropping its blank fields', () => {
    const values = toFormValues(STORED, 'company');
    const row = {
      ...emptyRow('experts'),
      name: { value: 'A. Karimov', currency: '' },
      years_experience: { value: '12', currency: '' },
    };
    const withRow = {
      ...values,
      collections: { ...values.collections, experts: { state: 'rows' as const, rows: [row] } },
    };
    expect(schema.safeParse(withRow).success).toBe(true);
    expect(toProfileInput(withRow, STORED, 'company').capability.collections.experts).toEqual([
      { name: 'A. Karimov', years_experience: 12 },
    ]);
  });
});

describe('profile form: money input', () => {
  it('needs an amount with a currency, never a bare number', () => {
    expect(fieldIssue('money', { value: '2500000', currency: 'USD' }, 2026)).toBeNull();
    expect(fieldIssue('money', { value: '2500000', currency: '' }, 2026)).toBe('currency');
    expect(fieldIssue('money', { value: '2,5 mln', currency: 'USD' }, 2026)).toBe('amount');
    expect(fieldIssue('money', { value: '-5', currency: 'USD' }, 2026)).toBe('amount');
    expect(fieldIssue('money', { value: '', currency: '' }, 2026)).toBeNull();
  });

  it('reports the currency issue on the currency input', () => {
    const values = toFormValues(STORED, 'company');
    const result = schema.safeParse({
      ...values,
      scalars: { ...values.scalars, liquid_assets: { value: '100000', currency: '' } },
    });
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['scalars', 'liquid_assets', 'currency'],
    ]);
  });

  it('checks numbers and years', () => {
    expect(fieldIssue('number', { value: '12', currency: '' }, 2026)).toBeNull();
    expect(fieldIssue('number', { value: 'twelve', currency: '' }, 2026)).toBe('number');
    expect(fieldIssue('year', { value: '2040', currency: '' }, 2026)).toBe('year');
    expect(fieldIssue('year', { value: '2019', currency: '' }, 2026)).toBeNull();
  });
});

describe('profile form: bid security', () => {
  it('offers the field the L1 bid-security rule reads and writes it back as money', () => {
    const values = toFormValues(STORED, 'company');
    expect(values.scalars.bid_security).toEqual({ value: '', currency: '' });
    const input = toProfileInput(
      {
        ...values,
        scalars: { ...values.scalars, bid_security: { value: '280000', currency: 'USD' } },
      },
      STORED,
      'company',
    );
    expect(input.capability.scalars.bid_security).toEqual({ amount: 280_000, currency: 'USD' });
  });
});
