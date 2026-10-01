'use client';

import { useAuth } from '@clerk/nextjs';
import { createApiClient, type ApiClient } from '@pintell/api-client';
import { useLocale } from 'next-intl';
import { useMemo } from 'react';

import { publicEnv } from '@/env';

import { noStoreFetch } from './no-store-fetch';

/**
 * The API client for client components. The Clerk token is fetched per request (Clerk
 * caches and refreshes it), and `Accept-Language` follows the interface language.
 */
export function useApi(): ApiClient {
  const { getToken } = useAuth();
  const locale = useLocale();
  return useMemo(
    () =>
      createApiClient({
        baseUrl: publicEnv.apiUrl,
        getToken: () => getToken(),
        fetch: noStoreFetch,
        locale,
      }),
    [getToken, locale],
  );
}
