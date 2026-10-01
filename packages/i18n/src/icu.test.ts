import { ensureError } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { flatten } from './__fixtures__/flatten.js';
import { summariseIcu } from './__fixtures__/icu.js';
import { getMessages } from './catalogues.js';

const english = flatten(getMessages('en'));

/** CLDR plural categories each locale must cover in a `plural` argument. */
const PLURAL_CATEGORIES = {
  en: ['one', 'other'],
  uz: ['other'],
  ru: ['one', 'few', 'many', 'other'],
} as const;

describe('ICU reader', () => {
  it('finds arguments, plural selectors and tags, and ignores quoted text', () => {
    const summary = summariseIcu(
      "It's {count, plural, =0 {none} one {# day, <b>{zone}</b>} other {# days}} '{literal}' {rate, number}",
    );
    expect([...summary.arguments].sort()).toEqual([
      'b:tag',
      'count:plural',
      'rate:number',
      'zone:simple',
    ]);
    expect(summary.selectors.get('count')).toEqual(['=0', 'one', 'other']);
  });

  it('rejects unbalanced braces', () => {
    expect(() => summariseIcu('{count, plural, other {# days}')).toThrow();
    expect(() => summariseIcu('days}')).toThrow();
  });
});

describe('ICU placeholders across locales', () => {
  it('parses every message of every locale', () => {
    // One assertion over the collected failures: a per-message expect() made
    // this test the slowest in the package and reported only the first break.
    const broken: string[] = [];
    for (const locale of ['en', 'uz', 'ru'] as const) {
      for (const [path, message] of flatten(getMessages(locale))) {
        try {
          summariseIcu(message);
        } catch (error) {
          broken.push(`${locale}: ${path} — ${ensureError(error).message}`);
        }
      }
    }
    expect(broken).toEqual([]);
  });

  it.each(['uz', 'ru'] as const)('%s asks for exactly the arguments English asks for', (locale) => {
    for (const [path, message] of flatten(getMessages(locale))) {
      const expected = [...summariseIcu(english.get(path) ?? '').arguments].sort();
      expect([...summariseIcu(message).arguments].sort(), `${locale}: ${path}`).toEqual(expected);
    }
  });

  it.each(['en', 'uz', 'ru'] as const)('%s covers its plural categories', (locale) => {
    for (const [path, message] of flatten(getMessages(locale))) {
      const summary = summariseIcu(message);
      for (const argument of summary.arguments) {
        const [name = '', type] = argument.split(':');
        if (type !== 'plural') {
          continue;
        }
        const used = summary.selectors.get(name) ?? [];
        for (const category of PLURAL_CATEGORIES[locale]) {
          expect(used, `${locale}: ${path}`).toContain(category);
        }
      }
    }
  });
});
