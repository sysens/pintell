import { describe, expect, it } from 'vitest';

import { canonicalCountries, canonicalCountry, isInGroup, primaryCountry } from './regions.js';

/**
 * The spellings found stored on 2026-11-27, each under the name the World Bank
 * uses. Migration 0031 rewrites exactly these rows; this list and its VALUES
 * must name the same pairs.
 */
const STORED_VARIANTS: readonly (readonly [string, string])[] = [
  ['Turkey', 'Turkiye'],
  ['Türkiye', 'Turkiye'],
  ['Bosnia And Herzegovina', 'Bosnia and Herzegovina'],
  ['Egypt', 'Egypt, Arab Republic of'],
  ["Côte d'Ivoire", "Cote d'Ivoire"],
  ['Côte d’Ivoire', "Cote d'Ivoire"],
  ['Ivory Coast', "Cote d'Ivoire"],
  ['Congo, The Democratic Republic of the', 'Congo, Democratic Republic of'],
  ['Democratic Republic of the Congo', 'Congo, Democratic Republic of'],
  ['Dem. Rep. Congo', 'Congo, Democratic Republic of'],
  ['DR Congo', 'Congo, Democratic Republic of'],
  ['Moldova, Republic of', 'Moldova'],
  ['Republic of Moldova', 'Moldova'],
  ['Kyrgyzstan', 'Kyrgyz Republic'],
  ['Russia', 'Russian Federation'],
  ['Republic of India', 'India'],
  ['Lao PDR', "Lao People's Democratic Republic"],
  ['Laos', "Lao People's Democratic Republic"],
  ['Vietnam', 'Viet Nam'],
  ['Bénin', 'Benin'],
  ['Sénégal', 'Senegal'],
];

describe('canonicalCountry', () => {
  it.each(STORED_VARIANTS)('reads %s as %s', (variant, canonical) => {
    expect(canonicalCountry(variant)).toBe(canonical);
    expect(canonicalCountry(canonical)).toBe(canonical);
  });

  it('is one name for a country whichever bank spelled it', () => {
    // EBRD, AIIB and the World Bank, in that order.
    expect(new Set(['Turkey', 'Türkiye', 'Turkiye'].map(canonicalCountry))).toEqual(
      new Set(['Turkiye']),
    );
  });

  it('ignores letter case, spacing and the shape of an apostrophe', () => {
    expect(canonicalCountry('  turkey ')).toBe('Turkiye');
    expect(canonicalCountry('BOSNIA  AND HERZEGOVINA')).toBe('Bosnia and Herzegovina');
    expect(canonicalCountry('cote d`ivoire')).toBe("Cote d'Ivoire");
  });

  it('leaves a name it does not know as written', () => {
    expect(canonicalCountry('Uzbekistan')).toBe('Uzbekistan');
    expect(canonicalCountry(' Papua  New Guinea ')).toBe('Papua New Guinea');
    expect(canonicalCountry('Atlantis')).toBe('Atlantis');
  });

  it('keeps a focus-region member in the region under another spelling', () => {
    expect(isInGroup('Moldova, Republic of')).toBe(true);
    expect(primaryCountry(['Turkey', 'Republic of Moldova'])).toBe('Moldova');
  });
});

describe('canonicalCountries', () => {
  it('lists each country once, in the order given', () => {
    expect(canonicalCountries(['Turkey', 'Georgia', 'Türkiye', '', 'Egypt'])).toEqual([
      'Turkiye',
      'Georgia',
      'Egypt, Arab Republic of',
    ]);
    expect(canonicalCountries([])).toEqual([]);
  });
});
