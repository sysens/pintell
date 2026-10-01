import { describe, expect, it } from 'vitest';

import { basicsDeclared, collectionAnswered, scalarsDeclared } from './profile-progress';

describe('profile progress', () => {
  it('counts the basics that hold an answer', () => {
    expect(
      basicsDeclared({
        name: ' Acme ',
        kind: 'firm',
        country: '',
        sectors: ['works'],
        countries: [],
      }),
    ).toEqual({ declared: 3, total: 5 });
  });

  it('counts an amount only with its currency, and never an empty field', () => {
    const specs = [
      { key: 'turnover', kind: 'money' },
      { key: 'staff', kind: 'number' },
      { key: 'iso', kind: 'boolean' },
      { key: 'year', kind: 'year' },
    ] as const;
    expect(
      scalarsDeclared(specs, {
        turnover: { value: '2500000', currency: '' },
        staff: { value: '40', currency: '' },
        iso: { value: 'no', currency: '' },
        year: { value: '  ', currency: '' },
      }),
    ).toEqual({ declared: 2, total: 4 });
    expect(
      scalarsDeclared(specs, { turnover: { value: '2500000', currency: 'USD' } }).declared,
    ).toBe(1);
  });

  it('treats "we have none" as an answer and an empty list of records as none given', () => {
    expect(collectionAnswered({ state: 'none', rows: [] })).toBe(true);
    expect(collectionAnswered({ state: 'rows', rows: [] })).toBe(false);
    expect(
      collectionAnswered({ state: 'rows', rows: [{ name: { value: 'ISO 9001', currency: '' } }] }),
    ).toBe(true);
    expect(collectionAnswered({ state: 'undeclared', rows: [] })).toBe(false);
    expect(collectionAnswered(undefined)).toBe(false);
  });
});
