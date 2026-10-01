import { describe, expect, it } from 'vitest';

import { TENDER_SLUG_FALLBACK, tenderSlug, transliterateCyrillic } from './slug.js';

describe('tenderSlug', () => {
  it('turns an English title into a readable slug', () => {
    expect(tenderSlug('Construction of Rural Roads in Samarkand Region (Lot 2)')).toBe(
      'construction-of-rural-roads-in-samarkand-region-lot-2',
    );
  });

  it('transliterates Russian', () => {
    expect(tenderSlug('Строительство школы в Ташкенте')).toBe('stroitelstvo-shkoly-v-tashkente');
    expect(tenderSlug('Поставка оборудования — лот №3')).toBe('postavka-oborudovaniya-lot-no3');
  });

  it('transliterates Uzbek, Kazakh and Tajik Cyrillic letters', () => {
    expect(transliterateCyrillic('Ўзбекистон ғалла қурилиш ҳудуд')).toBe(
      'ozbekiston galla qurilish hudud',
    );
    expect(tenderSlug('Қазақстан өңірі')).toBe('qazaqstan-ongiri');
    expect(tenderSlug('Ҷумҳурии Тоҷикистон')).toBe('jumhurii-tojikiston');
  });

  it('folds Latin accents', () => {
    expect(tenderSlug('Étude de faisabilité — réhabilitation')).toBe(
      'etude-de-faisabilite-rehabilitation',
    );
  });

  it('only ever emits URL-safe characters', () => {
    const slug = tenderSlug('<script>alert("x")</script> ../../etc/passwd?a=1&b=2#frag');
    expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it('cuts at a word boundary within the limit', () => {
    const slug = tenderSlug(
      'Supply and installation of laboratory equipment for the national institute',
      30,
    );
    expect(slug).toBe('supply-and-installation-of');
    expect(slug.length).toBeLessThanOrEqual(30);
  });

  it('cuts a single overlong word rather than dropping it', () => {
    expect(tenderSlug('a'.repeat(100), 10)).toBe('a'.repeat(10));
  });

  it('falls back when nothing readable survives', () => {
    expect(tenderSlug('—/—')).toBe(TENDER_SLUG_FALLBACK);
    expect(tenderSlug(null)).toBe(TENDER_SLUG_FALLBACK);
  });
});
