/** Headers only the fetcher decides; a caller's value is ignored. */
const FORBIDDEN = new Set([
  'host',
  'connection',
  'keep-alive',
  'content-length',
  'transfer-encoding',
  'te',
  'upgrade',
  'accept-encoding',
]);

/** Headers that identify the caller and never leave the origin they were given for. */
const SENSITIVE = new Set(['authorization', 'proxy-authorization', 'cookie']);

export type HeaderSource = Readonly<Record<string, string>>;

/** Lower-cased caller headers minus the forbidden ones, and minus credentials off-origin. */
export function callerHeaders(
  headers: HeaderSource | undefined,
  sameOrigin: boolean,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [rawName, value] of Object.entries(headers ?? {})) {
    const name = rawName.toLowerCase();
    if (FORBIDDEN.has(name) || (!sameOrigin && SENSITIVE.has(name))) {
      continue;
    }
    result[name] = value;
  }
  return result;
}

/**
 * Cookies set during one fetch, replayed only to the exact origin that set them.
 *
 * Some servers set a session cookie and redirect to themselves expecting it
 * back (the legacy `requests.Session` did that implicitly). Scoping by origin
 * — scheme, host and port — is stricter than a browser's domain matching on
 * purpose: a cookie never crosses to another host, and never downgrades from
 * HTTPS to HTTP. The jar lives for one `fetch` call and is then discarded.
 */
export class OriginCookieJar {
  readonly #byOrigin = new Map<string, Map<string, string>>();

  store(url: URL, setCookie: string | readonly string[] | undefined): void {
    if (setCookie === undefined) {
      return;
    }
    const lines = typeof setCookie === 'string' ? [setCookie] : setCookie;
    for (const line of lines) {
      const pair = line.split(';', 1)[0] ?? '';
      const equals = pair.indexOf('=');
      if (equals <= 0) {
        continue;
      }
      const jar = this.#byOrigin.get(url.origin) ?? new Map<string, string>();
      jar.set(pair.slice(0, equals).trim(), pair.slice(equals + 1).trim());
      this.#byOrigin.set(url.origin, jar);
    }
  }

  header(url: URL): string | null {
    const jar = this.#byOrigin.get(url.origin);
    if (jar === undefined || jar.size === 0) {
      return null;
    }
    return [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
  }
}

/** First value of a response header that may repeat. */
export function headerValue(value: string | readonly string[] | undefined): string | null {
  if (value === undefined) {
    return null;
  }
  return typeof value === 'string' ? value : (value[0] ?? null);
}
