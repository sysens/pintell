import type { Me, OrganizationStatus } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { decideMemberAccess, meRetryDelayMs } from './member-access';
import {
  isSignedInPath,
  reviewAccountOf,
  reviewSignInPath,
  reviewStateOf,
  safeReturnTo,
  signInRedirectFor,
} from './member-routes';

function me(status: OrganizationStatus | null): Me {
  return {
    user: { id: 'user_1', email: 'a@example.com', fullName: 'A', imageUrl: null },
    organization:
      status === null
        ? null
        : {
            id: 'org_1',
            name: 'Build LLC',
            slug: null,
            status,
            plan: 'standard',
            role: 'admin',
            kind: 'contractor',
            createdAt: '2026-09-01T00:00:00Z',
          },
    quota: null,
    permissions: { consoleModules: [], isSuperAdmin: false },
  };
}

describe('decideMemberAccess (requireMember)', () => {
  it('sends anonymous visitors to sign-in', () => {
    expect(decideMemberAccess({ signedIn: false, me: null, error: null })).toEqual({
      kind: 'sign-in',
    });
  });

  it('lets confirmed organizations in', () => {
    const payload = me('confirmed');
    expect(decideMemberAccess({ signedIn: true, me: payload, error: null })).toEqual({
      kind: 'member',
      me: payload,
    });
  });

  it('sends visitors without an organization to onboarding', () => {
    expect(decideMemberAccess({ signedIn: true, me: me(null), error: null }).kind).toBe(
      'onboarding',
    );
    expect(
      decideMemberAccess({ signedIn: true, me: null, error: 'organization_required' }).kind,
    ).toBe('onboarding');
  });

  it('keeps pending and rejected organizations out, saying which', () => {
    expect(decideMemberAccess({ signedIn: true, me: me('pending'), error: null })).toEqual({
      kind: 'review',
      state: 'pending',
    });
    expect(decideMemberAccess({ signedIn: true, me: me('rejected'), error: null })).toEqual({
      kind: 'review',
      state: 'rejected',
    });
    expect(decideMemberAccess({ signedIn: true, me: null, error: 'organization_pending' })).toEqual(
      { kind: 'review', state: 'pending' },
    );
    expect(
      decideMemberAccess({ signedIn: true, me: null, error: 'organization_rejected' }),
    ).toEqual({ kind: 'review', state: 'rejected' });
  });

  it('sends a pending session to sign-in, which forwards it to its task', () => {
    expect(decideMemberAccess({ signedIn: true, me: null, error: 'not_authenticated' })).toEqual({
      kind: 'sign-in',
    });
  });

  it('surfaces a token the API refuses instead of looping through sign-in', () => {
    // Clerk still honours the session, so the sign-in page would send the
    // visitor straight back to the access check, and that back to sign-in.
    expect(
      decideMemberAccess({ signedIn: true, me: null, error: 'authentication_failed' }),
    ).toEqual({ kind: 'error', code: 'authentication_failed' });
  });

  it('never grants access when the API fails', () => {
    expect(decideMemberAccess({ signedIn: true, me: null, error: 'service_unavailable' })).toEqual({
      kind: 'error',
      code: 'service_unavailable',
    });
    expect(decideMemberAccess({ signedIn: true, me: null, error: null })).toEqual({
      kind: 'error',
      code: 'internal_error',
    });
  });
});

describe('member route matcher (proxy)', () => {
  it('recognises member pages and tender tools', () => {
    expect(isSignedInPath('/chat')).toBe(true);
    expect(isSignedInPath('/dashboard')).toBe(true);
    expect(isSignedInPath('/saved-searches/abc')).toBe(true);
    expect(isSignedInPath('/tenders/OP1/compliance')).toBe(true);
    expect(isSignedInPath('/tenders/OP1/road-works')).toBe(false);
    expect(isSignedInPath('/tenders')).toBe(false);
    expect(isSignedInPath('/searching')).toBe(false);
  });

  it('builds a sign-in address that returns to the page', () => {
    expect(signInRedirectFor('/ru/chat', '?c=1')).toBe(
      '/ru/sign-in?redirect_url=%2Fru%2Fchat%3Fc%3D1',
    );
    expect(signInRedirectFor('/ru/tenders', '')).toBeNull();
    expect(signInRedirectFor('/chat', '')).toBeNull();
  });
});

describe('sign-in return (access check)', () => {
  it('lands a confirmed member on the dashboard unless a page was asked for', () => {
    expect(safeReturnTo(undefined, 'uz')).toBe('/uz/dashboard');
  });

  it('follows only local, locale-prefixed pages', () => {
    expect(safeReturnTo('/uz/tenders/OP1/experts?tab=2#top', 'uz')).toBe(
      '/uz/tenders/OP1/experts?tab=2#top',
    );
    expect(safeReturnTo(undefined, 'ru')).toBe('/ru/dashboard');
    expect(safeReturnTo(['/uz/chat'], 'uz')).toBe('/uz/dashboard');
    expect(safeReturnTo('https://evil.example/uz/chat', 'uz')).toBe('/uz/dashboard');
    expect(safeReturnTo('//evil.example/uz/chat', 'uz')).toBe('/uz/dashboard');
    expect(safeReturnTo('/\t/evil.example/uz/chat', 'uz')).toBe('/uz/dashboard');
    expect(safeReturnTo('/chat', 'uz')).toBe('/uz/dashboard');
  });

  it('never returns to an auth page', () => {
    expect(safeReturnTo('/uz/sign-in?redirect_url=%2Fuz%2Fchat', 'uz')).toBe('/uz/dashboard');
    expect(safeReturnTo('/uz/access-check', 'uz')).toBe('/uz/dashboard');
  });

  it('carries the review state to the sign-in page', () => {
    expect(reviewSignInPath('uz', 'pending', '/uz/chat')).toBe(
      '/uz/sign-in?review=pending&redirect_url=%2Fuz%2Fchat',
    );
    expect(reviewSignInPath('ru', 'rejected', '/ru/dashboard', 'expert')).toBe(
      '/ru/sign-in?review=rejected&redirect_url=%2Fru%2Fdashboard&account=expert',
    );
    expect(reviewAccountOf('expert')).toBe('expert');
    expect(reviewAccountOf(['expert'])).toBe('company');
    expect(reviewAccountOf(undefined)).toBe('company');
    expect(reviewStateOf('rejected')).toBe('rejected');
    expect(reviewStateOf('confirmed')).toBeNull();
    expect(reviewStateOf(undefined)).toBeNull();
  });
});

describe('meRetryDelayMs (GET /v1/me while a new account is synced)', () => {
  const notReady = { status: 503, code: 'service_unavailable', retryAfterSeconds: 1 } as const;

  it('asks again after the Retry-After the API gave, a bounded number of times', () => {
    expect(meRetryDelayMs(notReady, 0)).toBe(1000);
    expect(meRetryDelayMs({ ...notReady, retryAfterSeconds: 30 }, 1)).toBe(2000);
    expect(meRetryDelayMs({ ...notReady, retryAfterSeconds: null }, 0)).toBe(1000);
    expect(meRetryDelayMs(notReady, 2)).toBeNull();
  });

  it('never retries an answer that is final', () => {
    for (const failure of [
      { status: 401, code: 'not_authenticated', retryAfterSeconds: null },
      { status: 403, code: 'organization_pending', retryAfterSeconds: null },
      { status: 500, code: 'internal_error', retryAfterSeconds: null },
    ] as const) {
      expect(meRetryDelayMs(failure, 0)).toBeNull();
    }
  });

  it('routes a 503 that persists to an error the page can retry, not to sign-in', () => {
    expect(decideMemberAccess({ signedIn: true, me: null, error: 'service_unavailable' })).toEqual({
      kind: 'error',
      code: 'service_unavailable',
    });
  });
});
