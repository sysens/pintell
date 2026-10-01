import { describe, expect, it } from 'vitest';

import { flatten } from './__fixtures__/flatten.js';
import { CANONICAL_MESSAGES } from './canonical.js';
import { getMessages } from './catalogues.js';
import {
  INTL_LOCALE_TAGS,
  isLocale,
  LOCALE_NATIVE_NAMES,
  LOCALES,
  UZ_MONTHS,
  UZ_SHORT_MONTHS,
  uzMonthName,
} from './locales.js';
import { upstreamValueKey } from './upstream.js';

describe('locales', () => {
  it('recognises the product locales only', () => {
    expect(LOCALES.every((locale) => isLocale(locale))).toBe(true);
    expect(isLocale('kk')).toBe(false);
  });

  it('names each language in itself and falls back to English for Intl', () => {
    expect(LOCALE_NATIVE_NAMES).toEqual({ uz: 'Oʻzbekcha', en: 'English', ru: 'Русский' });
    for (const locale of LOCALES) {
      expect(INTL_LOCALE_TAGS[locale].at(-1)).toBe('en-GB');
    }
  });

  it('provides twelve Uzbek month names in both widths', () => {
    expect(UZ_MONTHS).toHaveLength(12);
    expect(UZ_SHORT_MONTHS).toHaveLength(12);
    expect(uzMonthName(6)).toBe('iyul');
    expect(uzMonthName(8, 'short')).toBe('sen');
    expect(() => uzMonthName(12)).toThrow(RangeError);
  });
});

describe('Uzbek orthography', () => {
  it('writes oʻ and gʻ with U+02BB and the tutuq belgisi with U+02BC', () => {
    for (const [path, message] of flatten(getMessages('uz'))) {
      // Stand-ins that break search, sorting and screen readers.
      expect(message, path).not.toMatch(/['`‘’]/);
      // U+02BB only ever modifies o or g.
      expect(message, path).not.toMatch(/[^oOgG]ʻ/);
    }
  });
});

describe('upstream values', () => {
  it('normalises upstream spellings to message keys', () => {
    expect(upstreamValueKey('Congo, Democratic Republic of')).toBe('congo_democratic_republic_of');
    expect(upstreamValueKey('Türkiye')).toBe('turkiye');
    expect(upstreamValueKey("Lao People's Democratic Republic")).toBe(
      'lao_people_s_democratic_republic',
    );
    expect(upstreamValueKey('  Quality And Cost-Based Selection ')).toBe(
      'quality_and_cost_based_selection',
    );
  });

  it('keys every upstream table by its normalised form', () => {
    for (const [group, entries] of Object.entries(CANONICAL_MESSAGES.countries)) {
      for (const key of Object.keys(entries)) {
        expect(upstreamValueKey(key), `${group}.${key}`).toBe(key);
      }
    }
  });

  it('finds the upstream spellings the legacy tables handled', () => {
    const { country, noticeType, procurementMethod } = CANONICAL_MESSAGES.countries;
    for (const raw of ['Kyrgyz Republic', 'Russian Federation', 'Yemen, Republic of', 'Monde']) {
      expect(Object.keys(country)).toContain(upstreamValueKey(raw));
    }
    expect(Object.keys(noticeType)).toContain(upstreamValueKey('Invitation for Bids'));
    expect(Object.keys(procurementMethod)).toContain(upstreamValueKey('Quality Based Selection'));
  });
});
