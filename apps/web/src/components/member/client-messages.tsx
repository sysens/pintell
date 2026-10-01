import { getMessages, pickMessages, type Locale, type Namespace } from '@pintell/i18n';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';

/** What every client component may translate, as in the root layout. */
const BASE_NAMESPACES = [
  'common',
  'errors',
  'webLayout',
  'webAuth',
] as const satisfies readonly Namespace[];

/**
 * Hands a member page's client components the extra namespaces they use.
 * The root layout ships only the shared ones to every visitor; a nested
 * provider replaces (does not merge) messages, so the base set is repeated.
 */
export function ClientMessages({
  locale,
  namespaces,
  children,
}: {
  locale: Locale;
  namespaces: readonly Namespace[];
  children: ReactNode;
}) {
  const messages = pickMessages(getMessages(locale), [...BASE_NAMESPACES, ...namespaces]);
  return <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>;
}
