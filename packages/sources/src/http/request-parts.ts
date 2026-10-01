/** `application/x-www-form-urlencoded`, spaces as `+`, the encoding a browser form submits. */
export function encodeForm(form: readonly (readonly [string, string])[]): string {
  return new URLSearchParams(
    form.map(([name, value]): [string, string] => [name, value]),
  ).toString();
}

/**
 * A redirect is followed only to the host that was asked, and never from
 * HTTPS down to plain HTTP, where a session cookie would travel in the clear.
 */
export function isSameHost(origin: URL, next: URL): boolean {
  const allowedProtocol =
    next.protocol === 'https:' || (next.protocol === 'http:' && origin.protocol === 'http:');
  return allowedProtocol && next.hostname.toLowerCase() === origin.hostname.toLowerCase();
}

export function lowerCaseKeys(headers: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
  );
}

/** Repair a first-party downgrade without ever transmitting its cookie/ticket over HTTP. */
export function redirectDestination(
  location: string,
  current: URL,
  origin: URL,
  upgradeInsecure = false,
): URL {
  const next = new URL(location, current);
  if (
    upgradeInsecure &&
    origin.protocol === 'https:' &&
    next.protocol === 'http:' &&
    next.hostname === origin.hostname &&
    next.port === ''
  ) {
    next.protocol = 'https:';
  }
  return next;
}
