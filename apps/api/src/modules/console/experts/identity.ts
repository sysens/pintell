import { createHash } from 'node:crypto';

import { TENDER_SLUG_FALLBACK, tenderSlug } from '@pintell/domain/tenders';

/**
 * Identity rules of the expert directory, ported from the legacy
 * `experts/models.py` (`expert_name_key`, `term_key`, `role_aliases`) and
 * `experts/linkedin.py` (`normalise_profile_url`). Pure functions; the
 * database's unique indexes are built on their output.
 */

/** Python's `casefold` for the cases that matter here (`ß` folds to `ss`). */
function fold(value: string): string {
  return value.normalize('NFKC').toLowerCase().replaceAll('ß', 'ss');
}

/**
 * SHA-256 of the folded letters and digits of a name, or null when it has
 * none. "Jane  O'Neil", "jane o'neil" and "JANE ONEIL" are one person.
 */
export function expertNameKey(fullName: string): string | null {
  const significant = fold(fullName).replace(/[^\p{L}\p{N}]/gu, '');
  return significant === '' ? null : createHash('sha256').update(significant, 'utf8').digest('hex');
}

/**
 * A vocabulary term's identity: case and spacing folded, punctuation kept,
 * because "C", "C#" and "C++" are three skills.
 */
export function termKey(name: string): string {
  return fold(name).split(/\s+/u).filter(Boolean).join(' ');
}

/** The names a taxonomy role answers to: "Team Leader / Project Director" is two aliases. */
export function roleAliases(name: string): string[] {
  return name
    .split(/[/,]/u)
    .map(termKey)
    .filter((alias) => alias !== '');
}

const CANONICAL_HOST = 'www.linkedin.com';
/** `/in/` is what LinkedIn issues today; `/pub/` still resolves on older CVs. */
const PERSON_PREFIXES = new Set(['in', 'pub']);

export type LinkedinResult =
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly reason: 'not_linkedin' | 'not_a_profile' | 'malformed' };

/**
 * The one string that identifies a LinkedIn profile. Dropped: the country
 * subdomain (same profile, another interface language), query and fragment
 * (where the link was copied from), letter case of the slug (issued lower-case,
 * resolved case-insensitively) and anything after the slug (a view of the
 * profile). Nothing is fetched.
 */
export function canonicalLinkedinUrl(raw: string): LinkedinResult {
  let text = raw.trim();
  if (!text.includes('://')) {
    text = `https://${text}`;
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (url.username !== '' || url.password !== '' || !/^https?:$/.test(url.protocol)) {
    return { ok: false, reason: 'malformed' };
  }
  const host = url.hostname.toLowerCase();
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) {
    return { ok: false, reason: 'not_linkedin' };
  }
  const segments = url.pathname.split('/').filter((segment) => segment !== '');
  const [prefix, slug] = segments;
  if (prefix === undefined || slug === undefined || !PERSON_PREFIXES.has(prefix.toLowerCase())) {
    return { ok: false, reason: 'not_a_profile' };
  }
  return {
    ok: true,
    url: `https://${CANONICAL_HOST}/${prefix.toLowerCase()}/${decodeSlug(slug).toLowerCase()}`,
  };
}

/** Slugs arrive percent-encoded from the browser bar; one form is stored. */
function decodeSlug(slug: string): string {
  try {
    return encodeURIComponent(decodeURIComponent(slug));
  } catch {
    return slug;
  }
}

/** A category slug (`[a-z0-9-]`); names with no Latin or Cyrillic letters get a fallback. */
export function categorySlug(name: string, fallbackSuffix: string): string {
  const slug = tenderSlug(name, 80);
  return slug === '' || slug === TENDER_SLUG_FALLBACK ? `category-${fallbackSuffix}` : slug;
}
