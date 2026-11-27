import { getMessages, pickMessages } from '@pintell/i18n';
import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';

// Country flags (flag-icons, MIT): only the `fi-xx` background rules are used; the browser fetches a flag's SVG when it is shown.
import 'flag-icons/css/flag-icons.min.css';
import '../globals.css';

import { fontVariables } from '../fonts';

import { ChatWidgetMount } from '@/components/chat/chat-widget-mount';
import { ClosedFooter, ClosedHeader } from '@/components/layout/closed-chrome';
import { ConsentBanner } from '@/components/layout/consent-banner';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { SkipLink } from '@/components/layout/skip-link';
import { AppProviders } from '@/components/providers/app-providers';
import { AuthProvider } from '@/components/providers/auth-provider';
import { clientEnv } from '@/env/client';
import { serverEnv } from '@/env/server';
import { resolveLocale } from '@/i18n/params';
import { routing } from '@/i18n/routing';
import { CONSENT_COOKIE, parseConsent, signalsDoNotTrack } from '@/lib/analytics/consent';
import { closedToViewer } from '@/lib/auth/closed-site';
import { siteMetadata } from '@/lib/seo/metadata';

/** Namespaces client components translate with `useTranslations`; the rest stay on the server. */
const CLIENT_NAMESPACES = ['common', 'errors', 'webLayout', 'webAuth'] as const;

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0f1b2b' },
  ],
};

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }
  const t = await getTranslations({ locale, namespace: 'webLayout.meta' });
  return siteMetadata({ locale, tagline: t('tagline'), description: t('description') });
}

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const locale = await resolveLocale(params);
  const [requestHeaders, cookieStore, common, closed] = await Promise.all([
    headers(),
    cookies(),
    getTranslations({ locale, namespace: 'common' }),
    // A closed site shows a visitor without a session no navigation and no account controls.
    closedToViewer(),
  ]);
  const nonce = requestHeaders.get('x-nonce') ?? undefined;
  return (
    <AuthProvider locale={locale}>
      <html lang={locale} className={fontVariables} suppressHydrationWarning>
        <body className="bg-background text-foreground flex min-h-dvh flex-col">
          <NextIntlClientProvider messages={pickMessages(getMessages(locale), CLIENT_NAMESPACES)}>
            <AppProviders
              nonce={nonce}
              analyticsAvailable={clientEnv.NEXT_PUBLIC_POSTHOG_KEY !== undefined}
              doNotTrack={signalsDoNotTrack(requestHeaders)}
              consent={parseConsent(cookieStore.get(CONSENT_COOKIE)?.value)}
            >
              <SkipLink label={common('a11y.skipToContent')} />
              {closed ? <ClosedHeader /> : <SiteHeader locale={locale} />}
              <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
                {children}
              </main>
              {closed ? <ClosedFooter /> : <SiteFooter contactEmail={serverEnv().CONTACT_EMAIL} />}
              <ConsentBanner />
              {/* Outside `main`: it floats over the page rather than joining its reading order. */}
              <ChatWidgetMount locale={locale} />
            </AppProviders>
          </NextIntlClientProvider>
        </body>
      </html>
    </AuthProvider>
  );
}
