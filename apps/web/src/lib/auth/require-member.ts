import 'server-only';

import { ApiRequestError, isApiRequestError, type ApiClient } from '@pintell/api-client';
import { ensureError, type ErrorCode, type Me } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { getLocale } from 'next-intl/server';
import { cache } from 'react';

import { withLocale } from '@/i18n/locale-path';
import { redirect } from '@/i18n/navigation';
import { createServerApi, isSignedIn } from '@/lib/api/server';
import { routes } from '@/lib/routes';

import { decideMemberAccess, type MemberAccess, meRetryDelayMs } from './member-access';

export interface MemberContext {
  me: Me;
  /** Member-scoped client (the viewer's token, never cached). */
  api: ApiClient;
  locale: Locale;
}

interface MeState {
  me: Me | null;
  error: ErrorCode | null;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * `GET /v1/me`, once per request however many components ask. A 503 (a new
 * account still being synced) is asked again after its `Retry-After`; if it
 * persists, the page shows its error with a retry button, never a sign-in.
 */
const readMe = cache(async (locale: Locale): Promise<MeState> => {
  const api = await createServerApi({ access: 'member', locale });
  for (let attempt = 0; ; attempt += 1) {
    try {
      return { me: await api.organization.me(), error: null };
    } catch (caught) {
      const failure = ensureError(caught);
      if (!isApiRequestError(failure)) {
        throw failure;
      }
      const delay = meRetryDelayMs(failure, attempt);
      if (delay === null) {
        return { me: null, error: failure.code };
      }
      await wait(delay);
    }
  }
});

/** The visitor's access without redirecting, for pages that adapt instead of gating. */
export const getViewerAccess = cache(async (locale: Locale): Promise<MemberAccess> => {
  const signedIn = await isSignedIn();
  if (!signedIn) {
    return decideMemberAccess({ signedIn, me: null, error: null });
  }
  return decideMemberAccess({ signedIn, ...(await readMe(locale)) });
});

/**
 * Gate for member pages. Call it first in the page (and in each Server Action
 * of that page): anonymous visitors go to sign-in and come back to `returnTo`
 * (a locale-free path such as `routes.chat`), visitors without an organization
 * go to onboarding, and members of a pending or rejected organization to the
 * access check, which offers a confirmed organization they also belong to, or
 * else ends their session and tells them why.
 * Server Actions have no locale segment: pass the page's `locale` there.
 */
export async function requireMember(returnTo: string, locale?: Locale): Promise<MemberContext> {
  const resolved = locale ?? (await getLocale());
  return memberContext(returnTo, resolved);
}

async function memberContext(returnTo: string, locale: Locale): Promise<MemberContext> {
  const access = await getViewerAccess(locale);
  switch (access.kind) {
    case 'member':
      return { me: access.me, api: await createServerApi({ access: 'member', locale }), locale };
    case 'sign-in': {
      const query = new URLSearchParams({ redirect_url: withLocale(returnTo, locale) });
      return redirect({ href: `${routes.signIn}?${query.toString()}`, locale });
    }
    case 'onboarding':
      return redirect({ href: routes.onboarding, locale });
    case 'review': {
      const query = new URLSearchParams({ redirect_url: withLocale(returnTo, locale) });
      return redirect({ href: `${routes.accessCheck}?${query.toString()}`, locale });
    }
    case 'error':
      throw new ApiRequestError({
        code: access.code,
        status: 0,
        message: 'The membership of the signed-in user could not be verified',
      });
  }
}

/** Gate for onboarding: signed in, with or without an organization. */
export async function requireSignedIn(returnTo: string, explicitLocale?: Locale): Promise<Locale> {
  const locale = explicitLocale ?? (await getLocale());
  if (!(await isSignedIn())) {
    const query = new URLSearchParams({ redirect_url: withLocale(returnTo, locale) });
    return redirect({ href: `${routes.signIn}?${query.toString()}`, locale });
  }
  return locale;
}
