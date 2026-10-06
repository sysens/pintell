import type { VendorProfile } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  emptyRow,
  fieldIssue,
  profileFormSchema,
  ROW_ORIGIN,
  toFormValues,
  toProfileInput,
} from './form';

const STORED: VendorProfile = {
  organizationId: 'org_1',
  name: 'Samarkand Roads LLC',
  kind: 'contractor',
  country: 'Uzbekistan',
  sectors: ['construction'],
  countries: ['Uzbekistan', 'Tajikistan'],
  capability: {
    scalars: {
      // Computed from the yearly turnover rows now: kept, never shown.
      annual_turnover_avg: { amount: 2_500_000, currency: 'USD' },
      not_debarred: false,
      legacy_key_kept: 'kept as is',
    },
    collections: {
      contracts: [
        {
          title: 'Road rehabilitation',
          // The single figure stored before the two value bases: kept, never shown.
          value: { amount: 800_000, currency: 'EUR' },
          completed_year: 2023,
        },
      ],
      equipment: [],
      // Individual key experts: replaced by staff numbers, kept as stored.
      experts: [{ name: 'A. Karimov', years_experience: 12 }],
    },
  },
  updatedAt: '2026-09-20T08:00:00Z',
};

const schema = profileFormSchema(2026, 'company');

describe('profile form: collections in three explicit states', () => {
  it('reads an absent collection as not declared, [] as declared none, and rows as rows', () => {
    const values = toFormValues(STORED, 'company');
    expect(values.collections.turnover?.state).toBe('undeclared');
    expect(values.collections.equipment).toEqual({ state: 'none', rows: [] });
    expect(values.collections.contracts?.state).toBe('rows');
    expect(values.collections.contracts?.rows[0]?.title).toEqual({
      value: 'Road rehabilitation',
      currency: '',
    });
    // The legacy field is not on the form; the row remembers the record it came from.
    expect(values.collections.contracts?.rows[0]?.value).toBeUndefined();
    expect(values.collections.contracts?.rows[0]?.[ROW_ORIGIN]).toEqual({
      value: '0',
      currency: '',
    });
    expect('experts' in values.collections).toBe(false);
  });

  it('writes the three states back and keeps what the editor does not show', () => {
    const values = toFormValues(STORED, 'company');
    const input = toProfileInput(values, STORED, 'company');
    expect('turnover' in input.capability.collections).toBe(false);
    expect(input.capability.collections.equipment).toEqual([]);
    expect(input.capability.collections.contracts).toEqual([
      {
        title: 'Road rehabilitation',
        value: { amount: 800_000, currency: 'EUR' },
        completed_year: 2023,
      },
    ]);
    expect(input.capability.collections.experts).toEqual([
      { name: 'A. Karimov', years_experience: 12 },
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
    expect(input.capability.scalars.annual_turnover_avg).toEqual({
      amount: 2_500_000,
      currency: 'USD',
    });
  });

  it('refuses the rows state without any row', () => {
    const values = toFormValues(STORED, 'company');
    const result = schema.safeParse({
      ...values,
      collections: { ...values.collections, turnover: { state: 'rows', rows: [] } },
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['collections', 'turnover', 'state']);
  });

  it('accepts a new row once filled, dropping its blank fields', () => {
    const values = toFormValues(STORED, 'company');
    const row = {
      ...emptyRow('turnover'),
      year: { value: '2024', currency: '' },
      total: { value: '5200000', currency: 'USD' },
      audited: { value: 'yes', currency: '' },
    };
    const withRow = {
      ...values,
      collections: { ...values.collections, turnover: { state: 'rows' as const, rows: [row] } },
    };
    expect(schema.safeParse(withRow).success).toBe(true);
    expect(toProfileInput(withRow, STORED, 'company').capability.collections.turnover).toEqual([
      { year: 2024, total: { amount: 5_200_000, currency: 'USD' }, audited: true },
    ]);
  });

  it('keeps each record’s hidden fields with its own row when an earlier row is removed', () => {
    const stored: VendorProfile = {
      ...STORED,
      capability: {
        ...STORED.capability,
        collections: {
          contracts: [
            { title: 'First', value: { amount: 1, currency: 'USD' } },
            { title: 'Second', value: { amount: 2, currency: 'USD' } },
          ],
        },
      },
    };
    const values = toFormValues(stored, 'company');
    const contracts = values.collections.contracts;
    const second = contracts?.rows[1];
    if (contracts === undefined || second === undefined) {
      throw new Error('expected two rows');
    }
    const input = toProfileInput(
      {
        ...values,
        collections: { ...values.collections, contracts: { ...contracts, rows: [second] } },
      },
      stored,
      'company',
    );
    expect(input.capability.collections.contracts).toEqual([
      { title: 'Second', value: { amount: 2, currency: 'USD' } },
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
