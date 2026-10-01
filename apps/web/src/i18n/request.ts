import { getMessages } from '@pintell/i18n';
import { locale as rootLocale } from 'next/root-params';
import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';

import { routing } from './routing';

/**
 * Time zone for dates next-intl formats without an explicit zone. Deadlines
 * and bare calendar dates are always formatted with their own zone (see
 * `src/lib/format`); this default only covers "synchronised at" moments,
 * shown in the product's home market.
 */
export const DEFAULT_TIME_ZONE = 'Asia/Tashkent';

export default getRequestConfig(async ({ locale: requested }) => {
  // An explicit locale (`getTranslations({ locale })`, required in Server
  // Actions and route handlers) wins over the `[locale]` segment.
  const candidate = requested ?? (await rootLocale());
  const locale = hasLocale(routing.locales, candidate) ? candidate : routing.defaultLocale;
  return { locale, messages: getMessages(locale), timeZone: DEFAULT_TIME_ZONE };
});
