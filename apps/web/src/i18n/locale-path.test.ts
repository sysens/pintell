import { describe, expect, it } from 'vitest';

import { splitLocale, switchLocaleHref, withLocale } from './locale-path';

describe('locale paths', () => {
  it('splits the locale prefix from the path', () => {
    expect(splitLocale('/ru/tenders/OP1/road')).toEqual({
      locale: 'ru',
      path: '/tenders/OP1/road',
    });
    expect(splitLocale('/uz')).toEqual({ locale: 'uz', path: '/' });
    expect(splitLocale('/tenders')).toEqual({ locale: null, path: '/tenders' });
    expect(splitLocale('/english/page')).toEqual({ locale: null, path: '/english/page' });
  });

  it('prefixes locale-free paths', () => {
    expect(withLocale('/tenders', 'en')).toBe('/en/tenders');
    expect(withLocale('/', 'uz')).toBe('/uz');
    expect(withLocale('pricing', 'ru')).toBe('/ru/pricing');
  });

  it('keeps the page and its filters when switching language', () => {
    expect(switchLocaleHref('/uz/tenders', '?country=Uzbekistan&stage=open', 'ru')).toBe(
      '/ru/tenders?country=Uzbekistan&stage=open',
    );
    expect(switchLocaleHref('/en/tenders/OP1/road-works', '', 'uz')).toBe(
      '/uz/tenders/OP1/road-works',
    );
    expect(switchLocaleHref('/ru', '?', 'en')).toBe('/en');
    expect(switchLocaleHref('/en/pricing', 'a=1', 'ru')).toBe('/ru/pricing?a=1');
  });
});
