import 'server-only';

import { auth } from '@clerk/nextjs/server';
import { createApiClient, type ApiClient } from '@pintell/api-client';
import { getLocale } from 'next-intl/server';

import { serverApiBaseUrl } from '@/server-env';

import { noStoreFetch } from './no-store-fetch';

/**
 * The API client for server components and server actions, authenticated with the
 * signed-in operator's Clerk session token and sent to the in-cluster API origin.
 */
export async function getServerApi(): Promise<ApiClient> {
  const [session, locale] = await Promise.all([auth(), getLocale()]);
  return createApiClient({
    baseUrl: serverApiBaseUrl(),
    getToken: () => session.getToken(),
    fetch: noStoreFetch,
    locale,
  });
}
