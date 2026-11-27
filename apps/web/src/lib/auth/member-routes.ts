import { type AccountType, accountTypeSchema } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';

import { splitLocale, withLocale } from '@/i18n/locale-path';
import { routes } from '@/lib/routes';

import type { ReviewState } from './member-access';

/**
 * Pages that need a signed-in visitor, as locale-free path patterns. The proxy
 * sends anonymous visitors of these straight to sign-in (one redirect instead
 * of rendering, failing and redirecting). It is a convenience, not the guard:
 * every member page still calls `requireMember()` itself.
 *
 * Adding a member page: add its prefix to `MEMBER_PREFIXES` (or a tender tool
 * to `TENDER_TOOL_SEGMENTS` in `@/lib/tenders/tender-slug`).
 */
const MEMBER_PREFIXES = [
  routes.dashboard,
  routes.search,
  routes.chat,
  routes.experts,
  routes.profile,
  routes.savedSearches,
  routes.notifications,
  routes.organization,
  routes.recommendations,
  routes.onboarding,
  routes.accessCheck,
] as const;

/** Pages a sign-in must never return to: they would only start it again. */
const AUTH_PREFIXES = [routes.signIn, routes.signUp, routes.accessCheck] as const;

const TENDER_TOOL =
  /^\/tenders\/[^/]+\/(compliance|similar-awards|experts|tor-letter|partners)(\/|$)/;

/** Base for parsing relative return paths; any other origin marks a foreign address. */
const LOCAL_ORIGIN = 'https://pintell.invalid';

function hasPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** True for a locale-free path that only signed-in visitors may open. */
export function isSignedInPath(path: string): boolean {
  return MEMBER_PREFIXES.some((prefix) => hasPrefix(path, prefix)) || TENDER_TOOL.test(path);
}

/**
 * For a full pathname (`/uz/chat`), the sign-in page that returns to it, or
 * null when the path is public or carries no locale yet.
 */
export function signInRedirectFor(pathname: string, search: string): string | null {
  const { locale, path } = splitLocale(pathname);
  if (locale === null || !isSignedInPath(path)) {
    return null;
  }
  return signInPath(locale, `${pathname}${search}`);
}

/**
 * The pages a visitor without a session may still open while the site is
 * closed (`SITE_CLOSED`), as locale-free paths: home, which then shows the
 * welcome page instead of the landing page; sign-in, which nothing links to
 * but members reach by its address; and the privacy notice, which the consent
 * banner and the contact form point at. Registration is not among them.
 */
const OPEN_WHEN_CLOSED = [routes.signIn, routes.privacy] as const;

/** True for a locale-free path an anonymous visitor may open on a closed site. */
export function isOpenWhenClosed(path: string): boolean {
  return path === routes.home || OPEN_WHEN_CLOSED.some((prefix) => hasPrefix(path, prefix));
}

/**
 * Where the proxy sends a visitor without a session, or null to let the
 * request through. On a closed site that is the welcome page (`/uz`) for every
 * page but the few above, member pages included: they would otherwise show a
 * sign-in form. On an open site it is sign-in, for member pages only. A path
 * without a locale passes: the i18n routing gives it one and it is asked again.
 */
export function anonymousRedirectFor(
  pathname: string,
  search: string,
  siteClosed: boolean,
): string | null {
  if (!siteClosed) {
    return signInRedirectFor(pathname, search);
  }
  const { locale, path } = splitLocale(pathname);
  return locale === null || isOpenWhenClosed(path) ? null : withLocale(routes.home, locale);
}

/** `/uz/sign-in?redirect_url=…`; the sign-in returns to `redirect_url` through the access check. */
export function signInPath(locale: Locale, returnTo: string): string {
  const query = new URLSearchParams({ redirect_url: returnTo });
  return `${withLocale(routes.signIn, locale)}?${query.toString()}`;
}

/** `/uz/access-check?redirect_url=…`: where every sign-in lands before the page it was for. */
export function accessCheckPath(locale: Locale, returnTo: string): string {
  const query = new URLSearchParams({ redirect_url: returnTo });
  return `${withLocale(routes.accessCheck, locale)}?${query.toString()}`;
}

/**
 * The sign-in page after a refused session, saying the organization (or the
 * expert account, `account=expert`) is not confirmed.
 */
export function reviewSignInPath(
  locale: Locale,
  state: ReviewState,
  returnTo: string,
  accountType: AccountType = 'company',
): string {
  const query = new URLSearchParams({ review: state, redirect_url: returnTo });
  if (accountType === 'expert') {
    query.set('account', accountType);
  }
  return `${withLocale(routes.signIn, locale)}?${query.toString()}`;
}

/** The `account` query parameter of the sign-in page; a company unless it names an expert. */
export function reviewAccountOf(value: string | string[] | undefined): AccountType {
  const parsed = accountTypeSchema.safeParse(value);
  return parsed.success ? parsed.data : 'company';
}

/** The `review` query parameter of the sign-in page, when it names a known state. */
export function reviewStateOf(value: string | string[] | undefined): ReviewState | null {
  return value === 'pending' || value === 'rejected' ? value : null;
}

/** A locale-prefixed path (`/ru/chat?c=1`) as next-intl's `redirect` takes it. */
export function localizedHref(path: string, fallback: Locale): { href: string; locale: Locale } {
  const url = new URL(path, LOCAL_ORIGIN);
  const { locale, path: rest } = splitLocale(url.pathname);
  return { href: `${rest}${url.search}${url.hash}`, locale: locale ?? fallback };
}

/**
 * A `redirect_url` made safe to follow: a path on this site with a locale
 * prefix, never another origin and never an auth page (that would loop);
 * anything else becomes the member's dashboard.
 */
export function safeReturnTo(value: string | string[] | undefined, locale: Locale): string {
  const fallback = withLocale(routes.dashboard, locale);
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) {
    return fallback;
  }
  let url: URL;
  try {
    url = new URL(value, LOCAL_ORIGIN);
  } catch {
    return fallback;
  }
  const { locale: prefix, path } = splitLocale(url.pathname);
  if (
    url.origin !== LOCAL_ORIGIN ||
    prefix === null ||
    AUTH_PREFIXES.some((auth) => hasPrefix(path, auth))
  ) {
    return fallback;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}
