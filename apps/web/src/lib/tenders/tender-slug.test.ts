import { describe, expect, it } from 'vitest';

import { canonicalTenderSlug, TENDER_SLUG_FALLBACK, tenderSlug } from './tender-slug';

// The same examples as packages/domain/src/tenders/slug.test.ts: the web port
// must produce exactly the slugs the domain function does.
describe('tenderSlug (port of @pintell/domain)', () => {
  it('turns an English title into a readable slug', () => {
    expect(tenderSlug('Construction of Rural Roads in Samarkand Region (Lot 2)')).toBe(
      'construction-of-rural-roads-in-samarkand-region-lot-2',
    );
  });

  it('transliterates Russian and Central Asian Cyrillic', () => {
    expect(tenderSlug('Строительство школы в Ташкенте')).toBe('stroitelstvo-shkoly-v-tashkente');
    expect(tenderSlug('Поставка оборудования — лот №3')).toBe('postavka-oborudovaniya-lot-no3');
    expect(tenderSlug('Қазақстан өңірі')).toBe('qazaqstan-ongiri');
    expect(tenderSlug('Ҷумҳурии Тоҷикистон')).toBe('jumhurii-tojikiston');
  });

  it('folds Latin accents and emits only URL-safe characters', () => {
    expect(tenderSlug('Étude de faisabilité — réhabilitation')).toBe(
      'etude-de-faisabilite-rehabilitation',
    );
    expect(tenderSlug('<script>alert("x")</script> ../../etc/passwd?a=1')).toMatch(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    );
  });

  it('cuts at a word boundary, or cuts one overlong word', () => {
    expect(
      tenderSlug('Supply and installation of laboratory equipment for the national institute', 30),
    ).toBe('supply-and-installation-of');
    expect(tenderSlug('a'.repeat(100), 10)).toBe('a'.repeat(10));
  });

  it('falls back when nothing readable survives', () => {
    expect(tenderSlug('—/—')).toBe(TENDER_SLUG_FALLBACK);
    expect(tenderSlug(null)).toBe(TENDER_SLUG_FALLBACK);
  });
});

describe('canonicalTenderSlug', () => {
  it('never collides with a member tool segment', () => {
    expect(canonicalTenderSlug('Compliance')).toBe('compliance-tender');
    expect(canonicalTenderSlug('Partners')).toBe('partners-tender');
    expect(canonicalTenderSlug('Road works')).toBe('road-works');
  });
});
