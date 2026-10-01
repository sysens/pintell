'use client';

import { useAuth } from '@clerk/nextjs';
import { createApiClient, type ApiClient } from '@pintell/api-client';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';

import { clientEnv } from '@/env/client';

import { describeApiError } from './errors';

/**
 * The API client for Client Components (TanStack Query functions, mutations,
 * streams). Every request asks Clerk for a fresh session token, so a token
 * refreshed in the background is picked up without re-creating the client.
 */
export function useApiClient(): ApiClient {
  const { getToken } = useAuth({ treatPendingAsSignedOut: false });
  const locale = useLocale();
  return useMemo(
    () =>
      createApiClient({
        baseUrl: clientEnv.NEXT_PUBLIC_API_URL,
        locale,
        getToken: () => getToken(),
      }),
    [getToken, locale],
  );
}

/** Turns a failed call into the translated message for its error code, plus the reference. */
export function useApiErrorMessage(): (error: Error) => string {
  const t = useTranslations('errors');
  return useCallback(
    (error: Error) => {
      const failure = describeApiError(error);
      const message = t(`code.${failure.code}`);
      return failure.requestId === null
        ? message
        : `${message} ${t('client.requestId', { requestId: failure.requestId })}`;
    },
    [t],
  );
}
