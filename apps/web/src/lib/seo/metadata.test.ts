import { describe, expect, it } from 'vitest';

import { languageAlternates, pageMetadata, siteMetadata } from './metadata';

describe('pageMetadata', () => {
  const metadata = pageMetadata({
    locale: 'ru',
    path: '/tenders/OP1/road-works',
    title: 'Road works',
    description: 'Rehabilitation of rural roads.',
    type: 'article',
  });

  it('points the canonical URL at the page in its own language', () => {
    expect(metadata.alternates?.canonical).toBe('/ru/tenders/OP1/road-works');
  });

  it('lists every language version and an x-default', () => {
    expect(metadata.alternates?.languages).toEqual({
      uz: '/uz/tenders/OP1/road-works',
      en: '/en/tenders/OP1/road-works',
      ru: '/ru/tenders/OP1/road-works',
      'x-default': '/uz/tenders/OP1/road-works',
    });
    expect(languageAlternates('/')).toMatchObject({ uz: '/uz', 'x-default': '/uz' });
  });

  it('fills Open Graph with the locale and its alternates', () => {
    expect(metadata.openGraph).toMatchObject({
      title: 'Road works',
      url: '/ru/tenders/OP1/road-works',
      type: 'article',
      locale: 'ru_RU',
      alternateLocale: ['uz_UZ', 'en_GB'],
    });
  });

  it('keeps non-production deployments and noIndex pages out of search engines', () => {
    // The test environment is not production.
    expect(metadata.robots).toEqual({ index: false, follow: true });
    const hidden = pageMetadata({
      locale: 'en',
      path: '/sign-in',
      title: 'Sign in',
      description: 'x',
      noIndex: true,
    });
    expect(hidden.robots).toEqual({ index: false, follow: false });
  });
});

describe('siteMetadata', () => {
  it('sets the base URL, the title template and the site name', () => {
    const metadata = siteMetadata({ locale: 'uz', tagline: 'Tagline', description: 'About' });
    expect(metadata.metadataBase?.toString()).toBe('https://pintell.test/');
    expect(metadata.title).toEqual({ default: 'Pintell — Tagline', template: '%s | Pintell' });
    expect(metadata.openGraph).toMatchObject({ siteName: 'Pintell', locale: 'uz_UZ' });
  });
});
