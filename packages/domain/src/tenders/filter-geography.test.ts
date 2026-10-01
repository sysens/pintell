import { describe, expect, it } from 'vitest';

import { resolveTenderFilters } from './filter-geography.js';
import { CIS_PLUS_COUNTRIES } from './regions.js';

const FOCUS_REGION = CIS_PLUS_COUNTRIES.map((country) => country.name);

describe('resolveTenderFilters', () => {
  it('resolves country spellings and a known group', () => {
    const resolved = resolveTenderFilters({ country: ['Kyrgyzstan'], countryGroup: 'cis_plus' });
    expect(resolved.canonicalCountries).toEqual(['Kyrgyz Republic']);
    expect(resolved.countryGroupMembers).toEqual(FOCUS_REGION);
    expect(resolved).not.toHaveProperty('countryGroup');
  });

  it('turns an unknown group into null, which matches nothing', () => {
    expect(resolveTenderFilters({ countryGroup: 'atlantis' }).countryGroupMembers).toBeNull();
  });

  it('binds the focus switch to the product region in both directions', () => {
    expect(resolveTenderFilters({ focus: true }).focusCountries).toEqual(FOCUS_REGION);
    expect(resolveTenderFilters({ focus: false })).toMatchObject({
      focus: false,
      focusCountries: FOCUS_REGION,
    });
  });

  it('leaves every geography undefined when nothing asks for one', () => {
    const resolved = resolveTenderFilters({ q: 'irrigation', projectTeamLead: 'Ivanova' });
    expect(resolved).toMatchObject({ q: 'irrigation', projectTeamLead: 'Ivanova' });
    expect(resolved.canonicalCountries).toBeUndefined();
    expect(resolved.countryGroupMembers).toBeUndefined();
    expect(resolved.focusCountries).toBeUndefined();
  });
});
