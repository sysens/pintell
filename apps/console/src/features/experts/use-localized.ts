'use client';

import type { ExpertRoleRef, LocalizedText } from '@pintell/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback } from 'react';

/** A taxonomy name in the interface language; English stands in for a missing translation. */
export function useLocalized(): (text: LocalizedText) => string {
  const locale = useLocale();
  return useCallback(
    (text: LocalizedText) => (text[locale] === '' ? text.en : text[locale]),
    [locale],
  );
}

/** "Family › Role", the way a role reads everywhere in the console. */
export function useRoleLabel(): (role: ExpertRoleRef) => string {
  const t = useTranslations('consoleExperts.profile');
  const localized = useLocalized();
  return useCallback(
    (role: ExpertRoleRef) =>
      t('role', { family: localized(role.familyName), role: localized(role.name) }),
    [t, localized],
  );
}
