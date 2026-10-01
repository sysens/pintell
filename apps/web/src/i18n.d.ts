import type { AppMessages, Locale } from '@pintell/i18n';

declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: AppMessages;
  }
}
