'use client';

import { ensureError } from '@pintell/contracts';
import { LOCALE_NATIVE_NAMES } from '@pintell/i18n';
import { LocaleSelect } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { useFeedback } from '@/components/feedback/use-feedback';
import { setLocale } from '@/i18n/actions';

/** Interface language, stored in a cookie by a server action that re-renders the page. */
export function LocaleSwitcher() {
  const t = useTranslations('common.language');
  const locale = useLocale();
  const { failed } = useFeedback();
  const [pending, startTransition] = useTransition();
  return (
    <LocaleSelect
      value={locale}
      label={t('switcher')}
      localeNames={LOCALE_NATIVE_NAMES}
      className={pending ? 'opacity-60' : undefined}
      onValueChange={(next) => {
        startTransition(async () => {
          try {
            await setLocale(next);
          } catch (error) {
            failed(ensureError(error));
          }
        });
      }}
    />
  );
}
