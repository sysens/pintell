import type { VendorCapability } from '@pintell/contracts';

import { gramSimilarity, nameKey, trigrams } from './names.js';

/** One sanctioned firm or person, as a debarment list publishes it. */
export interface SanctionsEntry {
  readonly id: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly source: string;
  /** The bank that imposed it (IDB, World Bank, ADB… under cross-debarment). */
  readonly sanctionedBy: string | null;
  readonly nationality: string | null;
  /** `YYYY-MM-DD`; null while the sanction is ongoing. */
  readonly until: string | null;
}

export interface ScreeningMatch {
  readonly entryId: string;
  readonly name: string;
  /** The firm's own name that came close. */
  readonly matchedName: string;
  readonly score: number;
  readonly source: string;
  readonly sanctionedBy: string | null;
  readonly nationality: string | null;
  readonly until: string | null;
}

/**
 * How close a name must come to be shown for review. A possible match is never
 * a finding (M3 §5: "Fuzzy match natijasi hech qachon 'debarred' deb e'lon
 * qilinmaydi"): the firm, or an operator, looks at it.
 */
export const POSSIBLE_MATCH_SCORE = 0.75;
/** Below this a key is compared only for equality: "abc" is near too much. */
const FUZZY_KEY_LENGTH = 4;
/** "AO" or "UZ" alone identify nobody. */
const MIN_KEY_LENGTH = 2;
const MAX_MATCHES = 10;
/** A firm has a few spellings; past this a profile is padding the screening. */
export const MAX_SCREENED_NAMES = 10;

interface PreparedName {
  readonly name: string;
  readonly key: string;
  readonly grams: ReadonlySet<string>;
}

/** A list entry with its spellings reduced once, however many firms are screened. */
export interface PreparedEntry {
  readonly entry: SanctionsEntry;
  readonly names: readonly PreparedName[];
}

function prepare(name: string): PreparedName | null {
  const key = nameKey(name);
  return key.length < MIN_KEY_LENGTH ? null : { name, key, grams: trigrams(key) };
}

export function prepareSanctions(entries: readonly SanctionsEntry[]): PreparedEntry[] {
  return entries.map((entry) => ({
    entry,
    names: [entry.name, ...entry.aliases].flatMap((name) => prepare(name) ?? []),
  }));
}

function texts(value: VendorCapability['scalars'][string] | undefined): string[] {
  if (typeof value === 'string') {
    return [value];
  }
  return Array.isArray(value) ? value : [];
}

/** Every name the firm goes by: the organization's own and the legal block's spellings. */
export function profileNames(organizationName: string, capability: VendorCapability): string[] {
  const keys = [
    'legal_name_latin',
    'legal_name_cyrillic',
    'legal_name_english',
    'former_names',
    'name_aliases',
  ];
  const names = [organizationName, ...keys.flatMap((key) => texts(capability.scalars[key]))];
  return [...new Set(names.map((name) => name.trim()).filter((name) => name !== ''))].slice(
    0,
    MAX_SCREENED_NAMES,
  );
}

/**
 * Whether any of the names can be screened at all. A firm whose every name
 * reduces to nothing (a script the transliteration does not cover) is not
 * screened rather than declared clean.
 */
export function screenable(names: readonly string[]): boolean {
  return names.some((name) => prepare(name) !== null);
}

function score(own: PreparedName, listed: PreparedName): number {
  if (own.key === listed.key) {
    return 1;
  }
  // A short key is a match only when it is the same key.
  if (own.key.length < FUZZY_KEY_LENGTH || listed.key.length < FUZZY_KEY_LENGTH) {
    return 0;
  }
  return gramSimilarity(own.grams, listed.grams);
}

/**
 * The entries a firm's names come close to, closest first. An entry whose
 * sanction ended before `today` (`YYYY-MM-DD`) bars nobody and is skipped.
 */
export function screenNames(
  names: readonly string[],
  entries: readonly PreparedEntry[],
  today: string,
): ScreeningMatch[] {
  const own = names.flatMap((name) => prepare(name) ?? []);
  const matches: ScreeningMatch[] = [];
  for (const { entry, names: listed } of entries) {
    if (entry.until !== null && entry.until < today) {
      continue;
    }
    let best: { score: number; matchedName: string } | null = null;
    for (const spelling of listed) {
      for (const candidate of own) {
        const similarity = score(candidate, spelling);
        if (similarity >= POSSIBLE_MATCH_SCORE && (best === null || similarity > best.score)) {
          best = { score: similarity, matchedName: candidate.name };
        }
      }
    }
    if (best !== null) {
      matches.push({
        entryId: entry.id,
        name: entry.name,
        matchedName: best.matchedName,
        score: Math.round(best.score * 100) / 100,
        source: entry.source,
        sanctionedBy: entry.sanctionedBy,
        nationality: entry.nationality,
        until: entry.until,
      });
    }
  }
  return matches.sort((left, right) => right.score - left.score).slice(0, MAX_MATCHES);
}
