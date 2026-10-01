'use client';

import { upstreamValueKey } from '@pintell/i18n';
import { useMessages } from 'next-intl';
import { useCallback } from 'react';

/** Upstream vocabularies the `countries` namespace translates. */
export type UpstreamGroup = 'country' | 'noticeType' | 'procurementMethod';

/**
 * Display text for a value the banks publish in English: our translation when the
 * vocabulary lists it, else the API's label, else the value as published.
 */
export function useUpstreamLabel(
  group: UpstreamGroup,
): (value: string, label?: string | null) => string {
  const messages = useMessages();
  const table: Readonly<Record<string, string | undefined>> = messages.countries[group];
  return useCallback(
    (value: string, label?: string | null) => table[upstreamValueKey(value)] ?? label ?? value,
    [table],
  );
}
