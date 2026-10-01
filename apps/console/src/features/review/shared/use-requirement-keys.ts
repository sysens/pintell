'use client';

import type { RequirementKeyListParams } from '@pintell/api-client';
import { isCanonicalKey, type LocalizedText } from '@pintell/contracts';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

const WHOLE_VOCABULARY: RequirementKeyListParams = { includeInactive: true };

/** The whole key vocabulary (hundreds of keys at most), inactive keys included, for pickers. */
export function useRequirementVocabulary() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.requirementKeys.list(WHOLE_VOCABULARY),
    queryFn: ({ signal }) => api.console.requirementKeys.list(WHOLE_VOCABULARY, { signal }),
    staleTime: 60_000,
  });
}

/**
 * A key's name in the interface language: the vocabulary's own label, else the canonical
 * label shipped with the enums, else the English label, else the key itself.
 */
export function useKeyLabel(): (key: string, labels?: LocalizedText | null) => string {
  const locale = useLocale();
  const tKey = useTranslations('enums.requirementKey');
  return useCallback(
    (key: string, labels?: LocalizedText | null) => {
      const own = labels?.[locale].trim() ?? '';
      if (own !== '') {
        return own;
      }
      if (isCanonicalKey(key)) {
        return tKey(key);
      }
      const english = labels?.en.trim() ?? '';
      return english === '' ? key : english;
    },
    [locale, tKey],
  );
}
