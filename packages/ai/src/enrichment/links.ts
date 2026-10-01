/**
 * Which search-result links place a person professionally. Everything else a
 * search returns — news, aggregators, people-search databases — is about the
 * person rather than published by or with them, and is dropped.
 */
export const LINK_KINDS = ['publication', 'worldbank', 'profile'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

/** Checked in order: the Bank's repositories live on worldbank.org hosts, so publications come first. */
const KIND_DOMAINS: readonly (readonly [LinkKind, readonly string[]])[] = [
  [
    'publication',
    [
      'openknowledge.worldbank.org',
      'documents.worldbank.org',
      'doi.org',
      'ssrn.com',
      'researchgate.net',
    ],
  ],
  ['worldbank', ['worldbank.org', 'ifc.org', 'miga.org']],
];

/** People-search and data-broker hosts, named so a plausible result never becomes a stored profile. */
const BROKERS = [
  'rocketreach',
  'zoominfo',
  'apollo',
  'lusha',
  'signalhire',
  'contactout',
  'hunter',
  'snov',
  'clearbit',
  'spokeo',
  'whitepages',
  'peoplefinder',
  'beenverified',
  'intelius',
];

function parse(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function onDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

export function classifyLink(raw: string): LinkKind | null {
  const url = parse(raw);
  if (url === null) {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (host.split('.').includes('scholar') && host.split('.').includes('google')) {
    return 'publication';
  }
  for (const [kind, domains] of KIND_DOMAINS) {
    if (domains.some((domain) => onDomain(host, domain))) {
      return kind;
    }
  }
  return onDomain(host, 'linkedin.com') && url.pathname.startsWith('/in/') ? 'profile' : null;
}

export function isAcceptableLink(raw: string): boolean {
  const url = parse(raw);
  if (url === null || !url.hostname.includes('.') || url.username !== '' || url.password !== '') {
    return false;
  }
  const labels = url.hostname.toLowerCase().split('.');
  return !labels.some((label) => BROKERS.includes(label)) && classifyLink(raw) !== null;
}
