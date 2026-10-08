import type { VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { withRegisteredCountry } from './registered-country.js';

const EMPTY: VendorCapability = { scalars: {}, collections: {} };

describe('withRegisteredCountry', () => {
  it('fills a blank country of incorporation from the country of registration', () => {
    const capability = withRegisteredCountry(
      { scalars: { legal_name_latin: 'Pintell' }, collections: {} },
      'Uzbekistan',
      'firm',
    );
    expect(capability.scalars).toEqual({
      legal_name_latin: 'Pintell',
      country_of_incorporation: 'Uzbekistan',
    });
  });

  it('keeps a country the legal section already states', () => {
    const declared: VendorCapability = {
      scalars: { country_of_incorporation: 'Kazakhstan' },
      collections: {},
    };
    expect(withRegisteredCountry(declared, 'Uzbekistan', 'contractor')).toBe(declared);
  });

  it('treats a whitespace answer as blank', () => {
    const capability = withRegisteredCountry(
      { scalars: { country_of_incorporation: '  ' }, collections: {} },
      'Uzbekistan',
      null,
    );
    expect(capability.scalars.country_of_incorporation).toBe('Uzbekistan');
  });

  it('adds no evidence, so the value stays a claim', () => {
    expect(withRegisteredCountry(EMPTY, 'Uzbekistan', 'firm').evidence).toBeUndefined();
  });

  it("does not turn an individual consultant's country into a citizenship", () => {
    expect(withRegisteredCountry(EMPTY, 'Uzbekistan', 'individual')).toBe(EMPTY);
  });

  it('changes nothing when no country was given', () => {
    expect(withRegisteredCountry(EMPTY, null, 'firm')).toBe(EMPTY);
    expect(withRegisteredCountry(EMPTY, ' ', 'firm')).toBe(EMPTY);
  });
});
