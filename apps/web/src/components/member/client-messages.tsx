import {
  type AppMessages,
  getMessages,
  pickMessages,
  type Locale,
  type Namespace,
} from '@pintell/i18n';
import { type AbstractIntlMessages, NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';

/** What every client component may translate, as in the root layout. */
const BASE_NAMESPACES = [
  'common',
  'errors',
  'webLayout',
  'webAuth',
] as const satisfies readonly Namespace[];

/**
 * One part of a namespace a page needs without the rest: the risk radar's
 * sentences (`webTenders.radar`, 3 kB) on the compliance page, whose decision
 * card fills findings as the tender page does, without the 23 kB of
 * `webTenders`.
 */
const PARTS = {
  'webTenders.radar': (all: AppMessages): AbstractIntlMessages => ({
    webTenders: { radar: all.webTenders.radar },
  }),
} as const;
export type MessagePart = keyof typeof PARTS;

/** The messages a page's client components get: the base set, its namespaces and parts. */
export function clientMessages(
  locale: Locale,
  namespaces: readonly Namespace[],
  parts: readonly MessagePart[] = [],
): AbstractIntlMessages {
  const all = getMessages(locale);
  const picked = [...BASE_NAMESPACES, ...namespaces];
  let messages: AbstractIntlMessages = { ...pickMessages(all, picked) };
  for (const part of parts) {
    // A part whose whole namespace is shipped already adds nothing.
    if (!picked.some((namespace) => part.startsWith(`${namespace}.`))) {
      messages = { ...PARTS[part](all), ...messages };
    }
  }
  return messages;
}

/**
 * Hands a member page's client components the extra namespaces they use.
 * The root layout ships only the shared ones to every visitor; a nested
 * provider replaces (does not merge) messages, so the base set is repeated.
 */
export function ClientMessages({
  locale,
  namespaces,
  parts,
  children,
}: {
  locale: Locale;
  namespaces: readonly Namespace[];
  parts?: readonly MessagePart[];
  children: ReactNode;
}) {
  return (
    <NextIntlClientProvider messages={clientMessages(locale, namespaces, parts)}>
      {children}
    </NextIntlClientProvider>
  );
}
