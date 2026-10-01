import { isLocale, type Locale } from '@pintell/i18n';

export interface LocalizedPath {
  /** The locale prefix, or null when the path has none. */
  locale: Locale | null;
  /** The rest of the path, always starting with `/`. */
  path: string;
}

/** Splits `/ru/tenders/OP1` into `ru` and `/tenders/OP1`. */
export function splitLocale(pathname: string): LocalizedPath {
  const match = /^\/([^/?#]+)(\/[^?#]*)?$/.exec(pathname);
  const first = match?.[1];
  if (first !== undefined && isLocale(first)) {
    return { locale: first, path: match?.[2] ?? '/' };
  }
  return { locale: null, path: pathname === '' ? '/' : pathname };
}

/** Prefixes a locale-free path: `/tenders` → `/uz/tenders`, `/` → `/uz`. */
export function withLocale(path: string, locale: Locale): string {
  const normalised = path.startsWith('/') ? path : `/${path}`;
  return normalised === '/' ? `/${locale}` : `/${locale}${normalised}`;
}

/**
 * The address of the current page in another language: same path, same query
 * string, so filters survive a language switch. The hash is dropped because
 * section anchors are not shared between languages.
 */
export function switchLocaleHref(pathname: string, search: string, target: Locale): string {
  const { path } = splitLocale(pathname);
  const query =
    search === '' || search === '?' ? '' : search.startsWith('?') ? search : `?${search}`;
  return `${withLocale(path, target)}${query}`;
}
