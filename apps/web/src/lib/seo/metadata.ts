import { DEFAULT_LOCALE, LOCALES, type Locale } from '@pintell/i18n';
import { BRAND_NAME } from '@pintell/ui';
import type { Metadata } from 'next';

import { clientEnv } from '@/env/client';
import { withLocale } from '@/i18n/locale-path';

/** Open Graph locale tags (language_TERRITORY). */
export const OG_LOCALES: Readonly<Record<Locale, string>> = {
  uz: 'uz_UZ',
  en: 'en_GB',
  ru: 'ru_RU',
};

/** Only production is indexed; staging and previews must never compete with it in search. */
function indexable(): boolean {
  return clientEnv.NEXT_PUBLIC_APP_ENV === 'production';
}

/** Defaults every page inherits from the locale layout. */
export function siteMetadata(input: {
  locale: Locale;
  tagline: string;
  description: string;
}): Metadata {
  return {
    metadataBase: new URL(clientEnv.NEXT_PUBLIC_SITE_URL),
    title: { default: `${BRAND_NAME} — ${input.tagline}`, template: `%s | ${BRAND_NAME}` },
    description: input.description,
    applicationName: BRAND_NAME,
    openGraph: { siteName: BRAND_NAME, type: 'website', locale: OG_LOCALES[input.locale] },
    twitter: { card: 'summary' },
    formatDetection: { telephone: false, email: false, address: false },
    robots: indexable() ? undefined : { index: false, follow: false },
  };
}

export interface PageMetadataInput {
  locale: Locale;
  /** Locale-free path of the page (`routes.*`), used for canonical and hreflang URLs. */
  path: string;
  title: string;
  description: string;
  type?: 'website' | 'article';
  /** Pages that should not appear in search results (sign-in, onboarding, filtered lists). */
  noIndex?: boolean;
}

/** Hreflang alternates for one path: each locale, plus `x-default` → Uzbek. */
export function languageAlternates(path: string): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const locale of LOCALES) {
    languages[locale] = withLocale(path, locale);
  }
  languages['x-default'] = withLocale(path, DEFAULT_LOCALE);
  return languages;
}

/** Title, description, canonical URL, hreflang alternates and Open Graph for one page. */
export function pageMetadata(input: PageMetadataInput): Metadata {
  const url = withLocale(input.path, input.locale);
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical: url, languages: languageAlternates(input.path) },
    openGraph: {
      title: input.title,
      description: input.description,
      url,
      type: input.type ?? 'website',
      siteName: BRAND_NAME,
      locale: OG_LOCALES[input.locale],
      alternateLocale: LOCALES.filter((locale) => locale !== input.locale).map(
        (locale) => OG_LOCALES[locale],
      ),
    },
    twitter: { card: 'summary', title: input.title, description: input.description },
    ...(input.noIndex === true || !indexable()
      ? { robots: { index: false, follow: !input.noIndex } }
      : {}),
  };
}
