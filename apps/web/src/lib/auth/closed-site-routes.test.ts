import { afterEach, describe, expect, it, vi } from 'vitest';

import { siteClosed } from '@/env/site-gate';

import { anonymousRedirectFor, isOpenWhenClosed } from './member-routes';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('siteClosed', () => {
  it('is off unless SITE_CLOSED says true', () => {
    for (const value of ['', 'false', '0', 'no', 'closed']) {
      vi.stubEnv('SITE_CLOSED', value);
      expect(siteClosed(), value).toBe(false);
    }
    for (const value of ['true', 'TRUE', ' true ', '1']) {
      vi.stubEnv('SITE_CLOSED', value);
      expect(siteClosed(), value).toBe(true);
    }
  });
});

describe('anonymousRedirectFor on a closed site', () => {
  const closed = (pathname: string, search = '') => anonymousRedirectFor(pathname, search, true);

  it('lets the welcome page, sign-in and the privacy notice through', () => {
    for (const pathname of [
      '/uz',
      '/en',
      '/ru/sign-in',
      '/en/sign-in/factor-one',
      '/en/sign-in/sso-callback',
      '/uz/legal/privacy',
    ]) {
      expect(closed(pathname), pathname).toBeNull();
    }
  });

  it('sends every other page to the welcome page of the same language', () => {
    for (const [pathname, target] of [
      ['/en/tenders', '/en'],
      ['/ru/tenders/OP00312345/road-works', '/ru'],
      ['/uz/awards', '/uz'],
      ['/en/companies/pearl-construction', '/en'],
      ['/en/pricing', '/en'],
      ['/en/about', '/en'],
      ['/en/legal/terms', '/en'],
      ['/en/legal/data-sources', '/en'],
      ['/en/sign-up', '/en'],
      ['/en/sign-up/verify-email-address', '/en'],
      ['/en/sign-inx', '/en'],
      ['/en/no-such-page', '/en'],
    ] as const) {
      expect(closed(pathname), pathname).toBe(target);
    }
  });

  it('shows member pages the welcome page too, never a sign-in form', () => {
    expect(closed('/ru/chat', '?c=1')).toBe('/ru');
    expect(closed('/en/dashboard')).toBe('/en');
    expect(closed('/uz/tenders/OP1/compliance')).toBe('/uz');
    expect(closed('/en/onboarding')).toBe('/en');
  });

  it('leaves a path without a language to the i18n routing, which asks again with one', () => {
    expect(closed('/')).toBeNull();
    expect(closed('/tenders')).toBeNull();
    expect(closed('/__clerk/v1/client')).toBeNull();
  });

  it('names the open pages by exact prefix', () => {
    expect(isOpenWhenClosed('/')).toBe(true);
    expect(isOpenWhenClosed('/sign-in')).toBe(true);
    expect(isOpenWhenClosed('/sign-up')).toBe(false);
    expect(isOpenWhenClosed('/legal')).toBe(false);
    expect(isOpenWhenClosed('/tenders')).toBe(false);
  });
});

describe('anonymousRedirectFor on an open site', () => {
  it('is the sign-in redirect of member pages, and nothing for public ones', () => {
    expect(anonymousRedirectFor('/ru/chat', '?c=1', false)).toBe(
      '/ru/sign-in?redirect_url=%2Fru%2Fchat%3Fc%3D1',
    );
    expect(anonymousRedirectFor('/ru/tenders', '', false)).toBeNull();
    expect(anonymousRedirectFor('/en/sign-up', '', false)).toBeNull();
    expect(anonymousRedirectFor('/en', '', false)).toBeNull();
  });
});
