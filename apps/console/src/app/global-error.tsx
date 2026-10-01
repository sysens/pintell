'use client';

import { DEFAULT_LOCALE, ensureError } from '@pintell/contracts';
import type { AppMessages } from '@pintell/i18n';
import * as Sentry from '@sentry/nextjs';
import { NextIntlClientProvider } from 'next-intl';
import { useEffect, useState } from 'react';

import { RouteError } from '@/components/feedback/route-error';

import './globals.css';

type FallbackMessages = Pick<AppMessages, 'common' | 'consoleLayout'>;

/**
 * Replaces the root layout when it fails, so no provider (and no language cookie) is
 * available: it renders in the default language with its own document and styles. The
 * catalogue is loaded on demand, keeping it out of every page's bundle.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const [messages, setMessages] = useState<FallbackMessages | null>(null);
  useEffect(() => {
    let active = true;
    import('@pintell/i18n')
      .then((i18n) => {
        if (active) {
          setMessages(
            i18n.pickMessages(i18n.getMessages(DEFAULT_LOCALE), ['common', 'consoleLayout']),
          );
        }
      })
      .catch((failure: Error) => {
        Sentry.captureException(ensureError(failure));
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <html lang={DEFAULT_LOCALE}>
      <body className="bg-canvas text-foreground font-sans antialiased">
        <main className="flex min-h-dvh items-center justify-center p-4">
          <div className="w-full max-w-lg">
            {messages === null ? null : (
              <NextIntlClientProvider locale={DEFAULT_LOCALE} messages={messages}>
                <RouteError error={error} retry={retry} />
              </NextIntlClientProvider>
            )}
          </div>
        </main>
      </body>
    </html>
  );
}
