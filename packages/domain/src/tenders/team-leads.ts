import type { EmailSource } from '@pintell/contracts';

import { nameKey } from './names.js';
import { foldAccents, tidy } from './text.js';

/**
 * Pure helpers for the World Bank task team leaders behind the third contact
 * tier. Only professional, employer-published information is in scope: a
 * derived work address is offered as a labelled candidate, and nothing off the
 * staff domain or from a people-search site is ever kept for a named person.
 */

export const STAFF_EMAIL_DOMAIN = 'worldbank.org';

/**
 * Confidence of an address derived from the staff pattern. The pattern collides
 * for common surnames and the Bank appends a digit to resolve it (`shassan6@`),
 * which cannot be guessed — so a derived address is a coin-flip candidate and
 * must stay labelled `pattern`, never presented as confirmed.
 */
export const PATTERN_EMAIL_CONFIDENCE = 0.5;

/** Keys longer than this are cut; the stored key column is bounded. */
const TEAM_LEAD_KEY_LENGTH = 160;

/** Name particles that do not enter the address pattern. */
const PARTICLES: ReadonlySet<string> = new Set([
  'van',
  'von',
  'der',
  'den',
  'de',
  'del',
  'della',
  'da',
  'di',
  'du',
  'la',
  'le',
  'el',
  'al',
  'bin',
  'ibn',
  'dos',
  'das',
  'ter',
  'ten',
  'af',
  'av',
]);

/** The stable identifier of a team lead, tolerant of spelling drift between projects. */
export function teamLeadKey(name: string): string {
  return nameKey(name).slice(0, TEAM_LEAD_KEY_LENGTH).trim();
}

/** The key as it appears in a URL: `mohini kak` -> `mohini-kak`. */
export function teamLeadUrlSlug(key: string): string {
  return key.trim().replace(/\s+/g, '-');
}

/** Converts a URL slug back to the stored key: `mohini-kak` -> `mohini kak`. */
export function teamLeadKeyFromSlug(slug: string): string {
  return tidy(slug.replace(/-/g, ' ')).toLowerCase();
}

/** Splits the projects feed's comma-separated `teamleadname` into names, in feed order. */
export function splitTeamLeadNames(raw: string | null | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map(tidy)
    .filter((name) => name !== '');
}

export interface DerivedWorkEmail {
  readonly email: string;
  readonly source: Extract<EmailSource, 'pattern'>;
  readonly confidence: number;
}

/**
 * The staff address pattern (first initial + surname at the staff domain)
 * applied to a name: Mohini Kak -> `mkak@worldbank.org`. Particles and initials
 * are dropped; a single name yields nothing rather than a guess.
 */
export function deriveWorkEmail(name: string): DerivedWorkEmail | null {
  const words = foldAccents(name)
    .split(/[\s,]+/)
    .filter((part) => part.replace(/\./g, '').length > 1 && !PARTICLES.has(part));
  const first = words[0];
  const last = words.at(-1);
  if (first === undefined || last === undefined || words.length < 2) {
    return null;
  }
  const initial = first.replace(/[^a-z]/g, '').slice(0, 1);
  const surname = last.replace(/[^a-z]/g, '');
  if (initial === '' || surname.length < 2) {
    return null;
  }
  return {
    email: `${initial}${surname}@${STAFF_EMAIL_DOMAIN}`,
    source: 'pattern',
    confidence: PATTERN_EMAIL_CONFIDENCE,
  };
}

/** Whether an address is on the staff domain; anything else is never stored for a named person. */
export function isStaffEmail(email: string): boolean {
  const at = email.lastIndexOf('@');
  const domain = email
    .slice(at + 1)
    .trim()
    .toLowerCase();
  return at > 0 && (domain === STAFF_EMAIL_DOMAIN || domain.endsWith(`.${STAFF_EMAIL_DOMAIN}`));
}

export type ProfessionalLinkKind = 'publication' | 'worldbank' | 'profile';

export interface ProfessionalLink {
  readonly url: string;
  readonly kind: ProfessionalLinkKind;
}

/**
 * Hosts worth keeping as a professional reference, narrowest first: the Bank's
 * own repository lives on a worldbank.org host, so the publication test must
 * run before the institutional one or every paper would read as a staff page.
 */
const LINK_KINDS: readonly (readonly [ProfessionalLinkKind, readonly string[]])[] = [
  [
    'publication',
    [
      'openknowledge.worldbank.org',
      'documents.worldbank.org',
      'doi.org',
      'ssrn.com',
      'researchgate.net',
      'scholar.google.',
    ],
  ],
  ['worldbank', ['worldbank.org', 'ifc.org', 'miga.org']],
  ['profile', ['linkedin.com/in/']],
];

/** People-search and data-broker sites, named so a plausible result never becomes a stored profile. */
const REJECTED_HOSTS: readonly string[] = [
  'rocketreach',
  'zoominfo',
  'apollo.io',
  'lusha',
  'signalhire',
  'contactout',
  'hunter.io',
  'snov.io',
  'clearbit',
  'spokeo',
  'whitepages',
  'peoplefinder',
  'beenverified',
  'intelius',
];

/** Labels a public professional URL, or null for anything that is not kept (news, brokers, junk). */
export function classifyProfessionalLink(url: string): ProfessionalLink | null {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  const location = `${host}${parsed.pathname.toLowerCase()}`;
  if (REJECTED_HOSTS.some((rejected) => host.includes(rejected))) {
    return null;
  }
  for (const [kind, markers] of LINK_KINDS) {
    if (markers.some((marker) => matchesMarker(host, location, marker))) {
      return { url, kind };
    }
  }
  return null;
}

/** A bare domain marker must be the host or a parent domain of it, never a substring of another host. */
function matchesMarker(host: string, location: string, marker: string): boolean {
  if (marker.includes('/') || marker.endsWith('.')) {
    return location.startsWith(marker) || location.includes(`.${marker}`);
  }
  return host === marker || host.endsWith(`.${marker}`);
}
