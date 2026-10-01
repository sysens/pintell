'use client';

import { upstreamValueKey } from '@pintell/i18n';
import { useMessages } from 'next-intl';
import { useCallback } from 'react';

type UpstreamGroup = 'country' | 'noticeType';

/**
 * The client-side twin of `upstreamLabel`: a value the banks publish in
 * English, translated when the vocabulary lists it and shown as published
 * otherwise. Needs the `countries` namespace in the client provider.
 */
export function useUpstreamLabel(group: UpstreamGroup = 'country'): (raw: string) => string {
  const messages = useMessages();
  const table: Readonly<Record<string, string>> = messages.countries[group];
  return useCallback((raw: string) => table[upstreamValueKey(raw)] ?? raw, [table]);
}
