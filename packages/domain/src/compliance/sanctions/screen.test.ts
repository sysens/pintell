import { describe, expect, it } from 'vitest';

import { nameKey, nameSimilarity } from './names.js';
import {
  prepareSanctions,
  profileNames,
  type SanctionsEntry,
  screenable,
  screenNames,
} from './screen.js';

const entry = (
  id: string,
  name: string,
  overrides: Partial<SanctionsEntry> = {},
): SanctionsEntry => ({
  id,
  name,
  aliases: [],
  source: 'idb',
  sanctionedBy: 'World Bank',
  nationality: 'Uzbekistan',
  until: null,
  ...overrides,
});

describe('nameKey', () => {
  it('reads one firm the same in Cyrillic, Latin and with its legal form', () => {
    expect(nameKey('ООО «Навои Мухандислик»')).toBe(nameKey('Navoi Muhandislik LLC'));
    expect(nameKey('Navoiy Muhandislik MChJ')).toBe('navoiy muhandislik');
    expect(nameKey('Xorazm Qurilish')).toBe(nameKey('Хоразм Курилиш'));
  });

  it('scores spellings of one name high and different names low', () => {
    const navoiy = nameKey('Navoiy Muhandislik');
    expect(nameSimilarity(navoiy, nameKey('Navoi Muhandislik'))).toBeGreaterThan(0.75);
    expect(nameSimilarity(navoiy, nameKey('Samarkand Water'))).toBeLessThan(0.2);
  });
});

describe('screenNames', () => {
  const entries = [
    entry('e1', 'Navoi Muhandislik LLC'),
    entry('e2', 'Samarkand Water Engineering'),
    entry('e3', 'Navoiy Muhandislik', { until: '2020-01-01' }),
    entry('e4', 'Тошкент Лойиҳа', { aliases: ['Toshkent Loyiha Instituti'] }),
  ];

  it('flags a close name for review, never one whose sanction has ended', () => {
    const matches = screenNames(
      ['Navoiy Muhandislik MChJ'],
      prepareSanctions(entries),
      '2026-10-06',
    );
    expect(matches.map((match) => match.entryId)).toEqual(['e1']);
    expect(matches[0]).toMatchObject({ matchedName: 'Navoiy Muhandislik MChJ', source: 'idb' });
  });

  it('reads aliases on both sides', () => {
    const matches = screenNames(
      ['Toshkent Loyiha Instituti MChJ'],
      prepareSanctions(entries),
      '2026-10-06',
    );
    expect(matches.map((match) => match.entryId)).toEqual(['e4']);
  });

  it('matches a short listed name only exactly, and never screens a name it cannot read', () => {
    const short = prepareSanctions([entry('e5', 'ABC Ltd')]);
    expect(screenNames(['ABC LLC'], short, '2026-10-06').map((m) => m.entryId)).toEqual(['e5']);
    expect(screenNames(['ABD LLC'], short, '2026-10-06')).toEqual([]);
    expect(screenable(['北京建设'])).toBe(false);
    expect(screenable(['Navoiy'])).toBe(true);
  });

  it('finds nothing for an unrelated firm', () => {
    expect(
      screenNames(['Fergana Roads Consulting'], prepareSanctions(entries), '2026-10-06'),
    ).toEqual([]);
  });
});

describe('profileNames', () => {
  it('collects every spelling the profile holds, once', () => {
    expect(
      profileNames('Navoiy Muhandislik', {
        scalars: {
          legal_name_latin: 'Navoiy Muhandislik MChJ',
          legal_name_cyrillic: 'Навоий Мухандислик МЧЖ',
          former_names: ['Navoiy Loyiha', 'Navoiy Muhandislik'],
        },
        collections: {},
      }),
    ).toEqual([
      'Navoiy Muhandislik',
      'Navoiy Muhandislik MChJ',
      'Навоий Мухандислик МЧЖ',
      'Navoiy Loyiha',
    ]);
  });
});
