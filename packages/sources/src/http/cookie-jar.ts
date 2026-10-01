import { parseCookie } from 'undici';

import { type Clock, systemClock } from './timing.js';

interface StoredCookie {
  readonly name: string;
  readonly value: string;
  /** Lower-case, without a leading dot. */
  readonly domain: string;
  /** Set without a `Domain` attribute: sent back to exactly this host only. */
  readonly hostOnly: boolean;
  readonly path: string;
  readonly secure: boolean;
  readonly expiresAt: number | null;
}

/**
 * The cookie handling a session-bound upstream needs (RFC 6265, the parts that
 * matter for one first-party host): host-only and domain cookies, path and
 * secure matching, `Max-Age` over `Expires`, replacement by name/domain/path.
 *
 * ADB's CMS keeps its guest session — and with it the server half of every
 * signed form state — in cookies. Without a jar, every postback after the
 * first lands in a new session and is answered with the search page.
 */
export class CookieJar {
  private cookies: StoredCookie[] = [];

  constructor(private readonly clock: Clock = systemClock) {}

  /** Number of live cookies held. */
  get size(): number {
    const now = this.clock().getTime();
    return this.cookies.filter((cookie) => !isExpired(cookie, now)).length;
  }

  /** Records the `Set-Cookie` headers of a response to `url`. Invalid cookies are ignored, as browsers ignore them. */
  store(url: URL, setCookieHeaders: readonly string[]): void {
    const host = url.hostname.toLowerCase();
    const now = this.clock().getTime();
    for (const header of setCookieHeaders) {
      const parsed = parseCookie(header);
      if (parsed === null || parsed.name === '') {
        continue;
      }
      const domainAttribute = parsed.domain?.toLowerCase().replace(/^\./u, '') ?? '';
      if (domainAttribute !== '' && !domainMatches(host, domainAttribute)) {
        continue;
      }
      const cookie: StoredCookie = {
        name: parsed.name,
        value: parsed.value,
        domain: domainAttribute === '' ? host : domainAttribute,
        hostOnly: domainAttribute === '',
        path: parsed.path?.startsWith('/') === true ? parsed.path : defaultPath(url.pathname),
        secure: parsed.secure === true,
        expiresAt: expiryOf(parsed.maxAge, parsed.expires, now),
      };
      this.cookies = this.cookies.filter(
        (held) =>
          !(
            held.name === cookie.name &&
            held.domain === cookie.domain &&
            held.path === cookie.path
          ),
      );
      if (!isExpired(cookie, now)) {
        this.cookies.push(cookie);
      }
    }
  }

  /** The `Cookie` header value for a request to `url`, or undefined when nothing applies. */
  cookieHeader(url: URL): string | undefined {
    const host = url.hostname.toLowerCase();
    const now = this.clock().getTime();
    this.cookies = this.cookies.filter((cookie) => !isExpired(cookie, now));
    const matching = this.cookies
      .filter(
        (cookie) =>
          (cookie.hostOnly ? host === cookie.domain : domainMatches(host, cookie.domain)) &&
          pathMatches(url.pathname, cookie.path) &&
          (!cookie.secure || url.protocol === 'https:'),
      )
      .sort((left, right) => right.path.length - left.path.length);
    if (matching.length === 0) {
      return undefined;
    }
    return matching.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
  }
}

function domainMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** RFC 6265 §5.1.4: the directory of the request path. */
function defaultPath(requestPath: string): string {
  if (!requestPath.startsWith('/')) {
    return '/';
  }
  const lastSlash = requestPath.lastIndexOf('/');
  return lastSlash <= 0 ? '/' : requestPath.slice(0, lastSlash);
}

/** RFC 6265 §5.1.4 path-match. */
function pathMatches(requestPath: string, cookiePath: string): boolean {
  if (requestPath === cookiePath) {
    return true;
  }
  if (!requestPath.startsWith(cookiePath)) {
    return false;
  }
  return cookiePath.endsWith('/') || requestPath.charAt(cookiePath.length) === '/';
}

function expiryOf(
  maxAge: number | undefined,
  expires: Date | number | undefined,
  now: number,
): number | null {
  if (maxAge !== undefined) {
    return maxAge <= 0 ? now : now + maxAge * 1000;
  }
  if (expires === undefined) {
    return null;
  }
  return typeof expires === 'number' ? expires : expires.getTime();
}

function isExpired(cookie: StoredCookie, now: number): boolean {
  return cookie.expiresAt !== null && cookie.expiresAt <= now;
}
