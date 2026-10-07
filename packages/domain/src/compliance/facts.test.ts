import type { ProfileRecord } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { capability } from './__fixtures__/bids.js';
import { type FactOptions, scalarFact } from './facts.js';

const published: FactOptions = { referenceYear: 2026, referenceDate: '2026-06-15' };
const yearOnly: FactOptions = { referenceYear: 2026 };

const years = (established: string, options: FactOptions) =>
  scalarFact(capability({ date_established: established }), 'general_experience_years', options)
    ?.value ?? null;

describe('years in operation', () => {
  it('counts whole years to the publication date', () => {
    expect(years('2023-12-31', published)).toBe(2);
    expect(years('2023-01-10', published)).toBe(3);
    expect(years('2023-06-15', published)).toBe(3);
  });

  it('counts conservatively when only the year is known, and never below zero', () => {
    expect(years('2023-01-10', yearOnly)).toBe(2);
    expect(years('2026-03-01', yearOnly)).toBeNull();
    expect(years('not a date', published)).toBeNull();
  });
});

const turnover = (rows: ProfileRecord[]) =>
  scalarFact(capability({}, { turnover: rows }), 'audited_financial_statements_years', yearOnly);

describe('audited years', () => {
  it('counts the consecutive audited years back from the last complete one', () => {
    const fact = turnover([
      { year: 2025, audited: true, evidence_ids: ['a25'] },
      { year: 2024, audited: true, evidence_ids: ['a24'] },
      { year: 2023, audited: false },
      { year: 2022, audited: true, evidence_ids: ['a22'] },
    ]);
    expect(fact).toMatchObject({ value: 2, verified: true, derivedFrom: 'turnover' });
  });

  it('stops at a missing year, and leaves an unanswered year open rather than short', () => {
    expect(turnover([{ year: 2024, audited: true }])?.value).toBe(0);
    expect(turnover([{ year: 2025, audited: true }, { year: 2024 }])).toBeNull();
  });

  it('is a claim until every counted year has its statement attached', () => {
    const fact = turnover([
      { year: 2025, audited: true, evidence_ids: ['a25'] },
      { year: 2024, audited: true, evidence_ids: [' '] },
    ]);
    expect(fact).toMatchObject({ value: 2, verified: false });
  });
});

describe('nationality eligibility', () => {
  const eligible = (country: string, bank: FactOptions['bank'], evidence = false) =>
    scalarFact(
      {
        scalars: { country_of_incorporation: country },
        collections: {},
        ...(evidence ? { evidence: { country_of_incorporation: ['doc-reg'] } } : {}),
      },
      'nationality_eligibility',
      { ...yearOnly, bank },
    );

  it('reads the bank membership rule the eligibility gate reads', () => {
    expect(eligible('Uzbekistan', 'adb')).toMatchObject({ value: true, verified: false });
    expect(eligible("O'zbekiston", 'adb', true)).toMatchObject({ value: true, verified: true });
    expect(eligible('Germany', 'worldbank')?.value).toBe(true);
  });

  it('reads an individual consultant’s citizenship the same way', () => {
    const expert = scalarFact(
      { scalars: { nationality: 'Tajikistan' }, collections: {} },
      'nationality_eligibility',
      { ...yearOnly, bank: 'adb' },
    );
    expect(expert).toMatchObject({ value: true, derivedFrom: 'nationality' });
  });

  it('leaves open a country no list places, and a tender of no known bank', () => {
    expect(eligible('Atlantis', 'adb')).toBeNull();
    expect(eligible('Uzbekistan', 'other')).toBeNull();
    expect(eligible('Uzbekistan', null)).toBeNull();
  });
});
