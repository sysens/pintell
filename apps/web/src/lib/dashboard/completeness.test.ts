import type { VendorProfile } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { profileCompleteness } from './completeness';

const BLANK: VendorProfile = {
  organizationId: 'org_1',
  name: 'Dilnoza Karimova',
  kind: 'individual',
  country: null,
  sectors: [],
  countries: [],
  capability: { scalars: {}, collections: {} },
  updatedAt: null,
};

describe('profileCompleteness', () => {
  it('counts only the fields the account’s own editor offers', () => {
    const expert = profileCompleteness(BLANK, 'expert');
    // 4 basics + 6 expert values + 4 expert collections.
    expect(expert).toMatchObject({ declared: 1, total: 15, percent: 7 });
    expect(expert.sections).toEqual({ done: 0, total: 6 });
    // 4 basics + 26 company values + 7 company collections (M3 sections A–I).
    const company = profileCompleteness({ ...BLANK, kind: 'firm' }, 'company');
    expect(company.total).toBe(37);
    // The basics and the nine sections the company editor lays out (A–I and other details).
    expect(company.sections).toEqual({ done: 0, total: 10 });
  });

  it('counts a collection declared as none and never an amount without a currency', () => {
    const completeness = profileCompleteness(
      {
        ...BLANK,
        country: 'Uzbekistan',
        sectors: ['consulting'],
        countries: ['Uzbekistan'],
        capability: {
          scalars: {
            academic_degree_level: 2,
            no_conflict_of_interest: false,
            annual_turnover_avg: { amount: 10, currency: '' },
          },
          collections: { languages: [], education: [{ degree: 'MSc' }] },
        },
      },
      'expert',
    );
    expect(completeness).toMatchObject({ declared: 8, total: 15, percent: 53 });
    // Basics and two collections answered; the values are not all declared yet.
    expect(completeness.sections).toEqual({ done: 3, total: 6 });
  });

  it('reaches 100% when everything is answered', () => {
    const complete = profileCompleteness(
      {
        ...BLANK,
        country: 'Uzbekistan',
        sectors: ['consulting'],
        countries: ['Uzbekistan'],
        capability: {
          scalars: {
            general_experience_years: 12,
            not_debarred: true,
            academic_degree_level: 3,
            professional_certification: true,
            professional_license: false,
            no_conflict_of_interest: true,
            nationality: 'Uzbekistan',
          },
          collections: { certificates: [], languages: [], assignments: [], education: [] },
        },
      },
      'expert',
    );
    expect(complete).toMatchObject({ percent: 100, sections: { done: 6, total: 6 } });
  });
});
