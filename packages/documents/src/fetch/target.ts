import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

import { ensureError } from '@pintell/contracts';

import { type BlockedCategory, classifyAddress } from './ip-policy.js';
import type { RejectedOutcome, UnreachableOutcome } from './outcome.js';

/** Ports a document server plausibly listens on. Anything else is an internal service. */
export const ALLOWED_PORTS: readonly number[] = [80, 443, 8080, 8443];

export interface ResolvedAddress {
  readonly address: string;
  readonly family: 4 | 6;
}

/** Resolves a hostname to every address it answers with. Injected in tests. */
export type Resolver = (hostname: string) => Promise<readonly ResolvedAddress[]>;

/** `getaddrinfo` via the OS, the same path a plain socket connect would take. */
export const systemResolver: Resolver = async (hostname) => {
  const answers = await lookup(hostname, { all: true, order: 'verbatim' });
  return answers.map((answer) => ({
    address: answer.address,
    family: answer.family === 6 ? 6 : 4,
  }));
};

/** A URL that passed every check, and the one address the connection is pinned to. */
export interface VettedTarget {
  readonly url: URL;
  readonly hostname: string;
  readonly address: string;
  readonly family: 4 | 6;
}

export type UrlCheck =
  | { readonly ok: true; readonly url: URL }
  | { readonly ok: false; readonly outcome: RejectedOutcome };

function rejected(
  reason: RejectedOutcome['reason'],
  detail: string,
): { ok: false; outcome: RejectedOutcome } {
  return { ok: false, outcome: { kind: 'rejected', reason, detail } };
}

/** Bare hostname: WHATWG keeps the brackets around an IPv6 literal. */
export function bareHostname(url: URL): string {
  const { hostname } = url;
  return hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
}

function effectivePort(url: URL): number {
  if (url.port !== '') {
    return Number(url.port);
  }
  return url.protocol === 'https:' ? 443 : 80;
}

/**
 * The checks that need no network: scheme, embedded credentials, port.
 *
 * Credentials in a URL are refused rather than stripped. They never belong in
 * a link printed in a notice, `user@host` is the classic way to make a hostile
 * host look like a trusted one, and forwarding them would hand a secret to
 * whichever host a redirect chose.
 */
export function checkUrl(raw: string | URL): UrlCheck {
  const url = typeof raw === 'string' ? URL.parse(raw.trim()) : raw;
  if (url === null) {
    return rejected('invalid_url', 'not an absolute URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return rejected('unsupported_scheme', `scheme ${url.protocol} is not fetched`);
  }
  if (url.username !== '' || url.password !== '') {
    return rejected('credentials_in_url', 'URL carries user credentials');
  }
  if (bareHostname(url) === '') {
    return rejected('invalid_url', 'URL has no host');
  }
  const port = effectivePort(url);
  if (!ALLOWED_PORTS.includes(port)) {
    return rejected('port_not_allowed', `port ${port} is not in the allow-list`);
  }
  return { ok: true, url };
}

function forbidden(
  address: string,
  category: BlockedCategory,
): { ok: false; outcome: RejectedOutcome } {
  return rejected(
    'forbidden_address',
    `host resolves to a non-public address (${address}, ${category})`,
  );
}

export type VetResult =
  | { readonly ok: true; readonly target: VettedTarget }
  | { readonly ok: false; readonly outcome: RejectedOutcome | UnreachableOutcome };

/**
 * Resolves the host and checks every address it answers with.
 *
 * All of them, not the first: a name that answers with one public and one
 * private address is either misconfigured or an attack, and the connection
 * layer would be free to pick either. The first address is then pinned for the
 * connection so no second lookup can swap it (DNS rebinding).
 *
 * A failed lookup is `unreachable`, not `rejected`: borrowers' DNS lapses and
 * comes back, and a settled refusal would never be retried.
 */
export async function vetUrl(url: URL, resolver: Resolver): Promise<VetResult> {
  const hostname = bareHostname(url);

  if (isIP(hostname) !== 0) {
    const verdict = classifyAddress(hostname);
    if (!verdict.allowed) {
      return forbidden(hostname, verdict.category);
    }
    return { ok: true, target: { url, hostname, address: hostname, family: verdict.family } };
  }

  let answers: readonly ResolvedAddress[];
  try {
    answers = await resolver(hostname);
  } catch (error) {
    const failure = ensureError(error);
    return {
      ok: false,
      outcome: {
        kind: 'unreachable',
        reason: 'dns_failure',
        detail: `lookup failed: ${failure.message}`,
      },
    };
  }

  let pinned: ResolvedAddress | undefined;
  for (const answer of answers) {
    const verdict = classifyAddress(answer.address);
    if (!verdict.allowed) {
      return forbidden(answer.address, verdict.category);
    }
    pinned ??= { address: answer.address, family: verdict.family };
  }
  if (pinned === undefined) {
    return {
      ok: false,
      outcome: { kind: 'unreachable', reason: 'dns_failure', detail: 'host has no addresses' },
    };
  }
  return { ok: true, target: { url, hostname, address: pinned.address, family: pinned.family } };
}
