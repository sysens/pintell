'use client';

import { LOCALE_NATIVE_NAMES, type Locale } from '@pintell/i18n';
import { LocaleSelect } from '@pintell/ui';
import { usePathname } from 'next/navigation';
import { useLocale } from 'next-intl';

import { switchLocaleHref } from '@/i18n/locale-path';

/**
 * Header language menu. Switching loads the same page and query in the other
 * language with a full navigation: Clerk's texts, `<html lang>` and every
 * server-rendered string change together, and next-intl remembers the choice
 * in its cookie.
 */
export function LocaleSwitcher({
  label,
  compact = false,
  className,
}: {
  label: string;
  /** Show the language code in the trigger, for the header row. */
  compact?: boolean;
  className?: string;
}) {
  const locale = useLocale();
  const pathname = usePathname();
  function change(next: Locale) {
    if (next !== locale) {
      window.location.assign(switchLocaleHref(pathname, window.location.search, next));
    }
  }
  return (
    <LocaleSelect
      value={locale}
      onValueChange={change}
      localeNames={LOCALE_NATIVE_NAMES}
      label={label}
      compact={compact}
      className={className}
    />
  );
}
