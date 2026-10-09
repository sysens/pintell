'use client';

import { ensureError } from '@pintell/contracts';
import { type AppMessages, DEFAULT_LOCALE } from '@pintell/i18n';
import * as Sentry from '@sentry/nextjs';
import { usePathname } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { useEffect, useState } from 'react';

import { ErrorPage } from '@/components/layout/error-page';
import { splitLocale } from '@/i18n/locale-path';

import { fontVariables } from './fonts';
import './globals.css';

type FallbackMessages = Pick<AppMessages, 'common' | 'webLayout'>;

/**
 * Replaces the `[locale]` root layout when the layout itself fails (say Clerk's
 * `auth()` on a request the proxy never saw), so none of its providers exist:
 * it renders its own document in the language of the address, Uzbek when the
 * address names none. The catalogue is loaded on demand, keeping it out of
 * every page's bundle.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const locale = splitLocale(usePathname()).locale ?? DEFAULT_LOCALE;
  const [messages, setMessages] = useState<FallbackMessages | null>(null);

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  useEffect(() => {
    let active = true;
    import('@pintell/i18n')
      .then((i18n) => {
        if (active) {
          setMessages(i18n.pickMessages(i18n.getMessages(locale), ['common', 'webLayout']));
        }
      })
      .catch((failure: Error) => {
        Sentry.captureException(ensureError(failure));
      });
    return () => {
      active = false;
    };
  }, [locale]);

  return (
    <html lang={locale} className={fontVariables}>
      <body className="bg-background text-foreground flex min-h-dvh flex-col">
        <main id="main" className="flex flex-1 flex-col">
          {messages === null ? null : (
            <NextIntlClientProvider locale={locale} messages={messages}>
              <ErrorPage digest={error.digest} retry={retry} />
            </NextIntlClientProvider>
          )}
        </main>
      </body>
    </html>
  );
}
