import { ClerkProvider } from '@clerk/nextjs';
import { pickMessages } from '@pintell/i18n';
import { clerkLocalization } from '@pintell/i18n/clerk';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Providers } from '@/components/providers/providers';
import { publicEnv } from '@/env';
import { SIGN_IN_PATH } from '@/lib/access/paths';
import { clerkAppearance } from '@/lib/clerk/appearance';

import { fontVariables } from './fonts';
import './globals.css';

/** Namespaces client components render; web-only catalogues never reach the browser. */
const CLIENT_NAMESPACES = [
  'common',
  'errors',
  'enums',
  'countries',
  'consoleLayout',
  'consoleDashboard',
  'consoleOrganizations',
  'consoleIngestion',
  'consoleSystem',
  'consoleExperts',
  'consoleExpertForm',
  'consoleNoticeForm',
  'consolePipeline',
  'consoleReview',
  'consoleAccess',
  'consoleAudit',
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleLayout.meta');
  return {
    title: { default: t('title'), template: `%s · ${t('title')}` },
    description: t('description'),
    robots: { index: false, follow: false },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, messages, requestHeaders] = await Promise.all([
    getLocale(),
    getMessages(),
    headers(),
  ]);
  const nonce = requestHeaders.get('x-nonce') ?? undefined;
  return (
    <html lang={locale} className={fontVariables} suppressHydrationWarning>
      <body className="bg-canvas text-foreground min-h-dvh font-sans antialiased">
        <ClerkProvider
          dynamic
          localization={clerkLocalization(locale)}
          signInUrl={SIGN_IN_PATH}
          // Accounts are created on the public site, never through Clerk's hosted pages.
          signUpUrl={
            publicEnv.webUrl === undefined ? undefined : `${publicEnv.webUrl}/${locale}/sign-up`
          }
          signInFallbackRedirectUrl="/"
          appearance={clerkAppearance}
        >
          <NextIntlClientProvider messages={pickMessages(messages, CLIENT_NAMESPACES)}>
            <Providers nonce={nonce}>{children}</Providers>
          </NextIntlClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
