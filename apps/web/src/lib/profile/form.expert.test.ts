import type { VendorProfile } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { emptyRow, profileFormSchema, toFormValues, toProfileInput } from './form';

const EXPERT: VendorProfile = {
  organizationId: 'org_expert',
  name: 'Dilnoza Karimova',
  kind: 'individual',
  country: 'Uzbekistan',
  sectors: ['consulting'],
  countries: ['Uzbekistan'],
  capability: {
    scalars: {
      academic_degree_level: 2,
      no_conflict_of_interest: true,
      // Declared before the account was an expert account: kept, never shown.
      annual_turnover_avg: { amount: 90_000, currency: 'USD' },
    },
    collections: {
      languages: [{ language: 'English', proficiency: 'fluent' }],
      contracts: [{ description: 'Kept as is' }],
    },
  },
  updatedAt: '2026-09-28T08:00:00Z',
};

describe('profile form for an expert account', () => {
  it('shows only the person-level fields', () => {
    const values = toFormValues(EXPERT, 'expert');
    expect(Object.keys(values.scalars)).toEqual([
      'general_experience_years',
      'not_debarred',
      'no_conflict_of_interest',
      'academic_degree_level',
      'professional_certification',
      'nationality',
      'professional_license',
    ]);
    // A diploma or a licence can verify a value; a declaration needs no document.
    expect(Object.keys(values.evidence)).toEqual([
      'general_experience_years',
      'academic_degree_level',
      'professional_certification',
      'nationality',
      'professional_license',
    ]);
    expect(Object.keys(values.collections)).toEqual([
      'certificates',
      'languages',
      'assignments',
      'education',
    ]);
    expect(values.scalars.academic_degree_level).toEqual({ value: '2', currency: '' });
    expect(values.collections.languages?.rows[0]?.proficiency).toEqual({
      value: 'fluent',
      currency: '',
    });
  });

  it('keeps what a company editor declared when the expert saves', () => {
    const values = toFormValues(EXPERT, 'expert');
    const input = toProfileInput(
      {
        ...values,
        scalars: { ...values.scalars, academic_degree_level: { value: '3', currency: '' } },
      },
      EXPERT,
      'expert',
    );
    expect(input.kind).toBe('individual');
    expect(input.capability.scalars).toEqual({
      academic_degree_level: 3,
      no_conflict_of_interest: true,
      annual_turnover_avg: { amount: 90_000, currency: 'USD' },
    });
    expect(input.capability.collections.contracts).toEqual([{ description: 'Kept as is' }]);
    expect('assignments' in input.capability.collections).toBe(false);
  });

  it('writes a new assignment with its years and IFI flag', () => {
    const values = toFormValues(EXPERT, 'expert');
    const row = {
      ...emptyRow('assignments'),
      title: { value: 'Water utility reform', currency: '' },
      start_year: { value: '2021', currency: '' },
      end_year: { value: '2023', currency: '' },
      funded_by_ifi: { value: 'yes', currency: '' },
    };
    const withRow = {
      ...values,
      collections: { ...values.collections, assignments: { state: 'rows' as const, rows: [row] } },
    };
    expect(profileFormSchema(2026, 'expert').safeParse(withRow).success).toBe(true);
    expect(toProfileInput(withRow, EXPERT, 'expert').capability.collections.assignments).toEqual([
      { title: 'Water utility reform', start_year: 2021, end_year: 2023, funded_by_ifi: true },
    ]);
  });

  it('refuses a kind of the other account type', () => {
    const expertAsFirm = { ...toFormValues(EXPERT, 'expert'), kind: 'firm' as const };
    const result = profileFormSchema(2026, 'expert').safeParse(expertAsFirm);
    expect(result.error?.issues.map((issue) => [issue.path, issue.message])).toEqual([
      [['kind'], 'account_type'],
    ]);
    const companyAsIndividual = {
      ...toFormValues({ ...EXPERT, kind: 'firm' }, 'company'),
      kind: 'individual' as const,
    };
    expect(profileFormSchema(2026, 'company').safeParse(companyAsIndividual).success).toBe(false);
  });
});
