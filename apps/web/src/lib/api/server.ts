import 'server-only';

import { auth } from '@clerk/nextjs/server';
import { createApiClient, type ApiClient } from '@pintell/api-client';
import type { Locale } from '@pintell/i18n';
import { getLocale } from 'next-intl/server';

import { serverEnv } from '@/env/server';

import { cachePolicyFor, requestUrl, type ApiAccess } from './fetch-policy';

export type { ApiAccess } from './fetch-policy';

export interface ServerApiOptions {
  /** `public` (default): anonymous and cached; `member`: the viewer's token, never cached. */
  access?: ApiAccess;
  /** Extra cache tags for public reads, for targeted `revalidateTag` calls. */
  tags?: readonly string[];
  /** Required outside a page render (route handlers such as the sitemap), where no locale segment exists. */
  locale?: Locale;
}

function cachingFetch(access: ApiAccess, tags: readonly string[]): typeof fetch {
  return (input, init) =>
    fetch(input, { ...init, ...cachePolicyFor(access, requestUrl(input), tags) });
}

async function sessionToken(): Promise<string | null> {
  // Pending sessions (a Clerk session task still open) send their token too:
  // the API treats them as signed out, and Clerk's sign-in page forwards a
  // pending session to its task. Signed-in users without an organization get
  // `organization_required`, which routes them to onboarding.
  const session = await auth({ treatPendingAsSignedOut: false });
  return session.getToken();
}

/**
 * The API client for Server Components, Server Actions and route handlers.
 * Requests go to `API_INTERNAL_URL` when set (inside the cluster), else to the
 * public API URL, and carry the request's locale as `Accept-Language`.
 */
export async function createServerApi(options: ServerApiOptions = {}): Promise<ApiClient> {
  const access = options.access ?? 'public';
  const locale = options.locale ?? (await getLocale());
  return createApiClient({
    baseUrl: serverEnv().apiBaseUrl,
    locale,
    fetch: cachingFetch(access, options.tags ?? []),
    ...(access === 'member' ? { getToken: sessionToken } : {}),
  });
}

/** Whether the current request carries a signed-in session (pending sessions included). */
export async function isSignedIn(): Promise<boolean> {
  const session = await auth({ treatPendingAsSignedOut: false });
  return session.isAuthenticated;
}

/**
 * The client a page should read viewer-dependent data with: the member client
 * for signed-in visitors (the answer may include member-only fields), the
 * shared cached one for everybody else.
 */
export async function createViewerApi(options: Omit<ServerApiOptions, 'access'> = {}): Promise<{
  api: ApiClient;
  signedIn: boolean;
}> {
  const signedIn = await isSignedIn();
  const api = await createServerApi({ ...options, access: signedIn ? 'member' : 'public' });
  return { api, signedIn };
}
