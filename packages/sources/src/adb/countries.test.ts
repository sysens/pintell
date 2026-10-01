import { describe, expect, it } from 'vitest';

import type { CountryContext } from '../types.js';
import {
  countriesFromAssignments,
  pickCountry,
  placeFromAssignments,
  resolveCountry,
} from './countries.js';

const ALIASES: Readonly<Record<string, string>> = { kyrgyzstan: 'Kyrgyz Republic' };
const CIS_PLUS: CountryContext = {
  canonicalCountry: (name) => ALIASES[name.trim().toLowerCase()] ?? name.trim(),
  focusCountries: new Set(['Uzbekistan', 'Kyrgyz Republic', 'Armenia', 'Azerbaijan', 'Tajikistan']),
};

describe('pickCountry', () => {
  it('takes a single country as published', () => {
    expect(pickCountry(['Vanuatu'], CIS_PLUS)).toBe('Vanuatu');
  });

  it("resolves ADB's spelling to the canonical one", () => {
    expect(pickCountry(['Kyrgyzstan'], CIS_PLUS)).toBe('Kyrgyz Republic');
  });

  it('files a regional assignment under the focus country it covers', () => {
    expect(pickCountry(['Fiji', 'Uzbekistan', 'Vanuatu'], CIS_PLUS)).toBe('Uzbekistan');
  });

  it('keeps the first country when none is in focus, and invents none', () => {
    expect(pickCountry(['Fiji', 'Vanuatu'], CIS_PLUS)).toBe('Fiji');
    expect(pickCountry([], CIS_PLUS)).toBe('');
  });
});

describe('resolveCountry (when the filter could not be read)', () => {
  const resolve = (
    title: string,
    assignment: string[] = [],
    agencies: { role: string; country: string; name?: string }[] = [],
  ): string =>
    resolveCountry(
      title,
      assignment,
      agencies.map((agency) => ({ name: agency.name ?? '', ...agency })),
      CIS_PLUS,
    );

  it('lets a stated assignment win', () => {
    expect(resolve('SC 1 PHI: Specialist', ['Vanuatu'])).toBe('Vanuatu');
  });

  it('reads the title code after the contract number', () => {
    expect(resolve('LOAN-4373 PRC: Guangxi Rural Development')).toBe('China');
    expect(resolve('SC 127061 TUR: Istanbul Resilience')).toBe('Turkiye');
  });

  it('reads the country a regional TA names in brackets', () => {
    expect(
      resolve('TA-10390 REG: Disaster Risk Transfer Facility - Consultant (TAJ) (E-058288-001)'),
    ).toBe('Tajikistan');
  });

  it('does not take acronyms for countries', () => {
    expect(resolve('SC 127007 REG: ADB/GEF Senior Specialist (MSME)')).toBe('');
  });

  it("uses the executing agency's country before the others", () => {
    const agencies = [
      { role: 'Implementing Agency', country: 'Regional' },
      { role: 'Executing Agency', country: 'Kyrgyzstan' },
    ];
    expect(resolve('TA-1 REG: Something', [], agencies)).toBe('Kyrgyz Republic');
  });

  it('accepts a country named once in the title', () => {
    expect(resolve('Diagnostic Assessment on Borrower Systems within Papua New Guinea')).toBe(
      'Papua New Guinea',
    );
  });

  it('leaves a genuinely regional notice without a country', () => {
    expect(
      resolve(
        'TA-10620 REG: Public Sector Management in Southeast Asia',
        [],
        [{ role: 'Executing Agency', country: 'Regional' }],
      ),
    ).toBe('');
    // Two members named is a comparison, not an assignment.
    expect(resolve('Lessons from Georgia and Armenia')).toBe('');
  });
});

describe('placement from the listing filter', () => {
  it('drops "Regional", which names no country', () => {
    expect(placeFromAssignments(['Regional'], CIS_PLUS)).toEqual({ country: '', countries: [] });
  });

  it('keeps every member country and files under the focus one', () => {
    expect(
      placeFromAssignments(['Regional', 'Azerbaijan', 'China', 'Uzbekistan'], CIS_PLUS),
    ).toEqual({
      country: 'Azerbaijan',
      countries: ['Azerbaijan', 'China', 'Uzbekistan'],
    });
    expect(countriesFromAssignments(['Kyrgyzstan', 'Kyrgyz Republic'], CIS_PLUS)).toEqual([
      'Kyrgyz Republic',
    ]);
  });
});
