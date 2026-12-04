import { gramSimilarity, nameKey, trigrams } from '../compliance/sanctions/names.js';
import { looseFirmKey } from './firm-key.js';

/**
 * The `source` of the World Bank's own debarment list. It names everyone
 * barred from Bank-financed contracts, cross-debarments included, so among
 * equally close listings its row is the one reported.
 */
export const WORLD_BANK_SANCTIONS = 'worldbank';

/** One debarment list entry with the dates the radar needs. */
export interface RadarSanction {
  readonly id: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly source: string;
  readonly sanctionedBy: string | null;
  /** The address the list gives. */
  readonly country: string | null;
  /**
   * Where the firm is registered or the person is a national. It can differ
   * from the address (a Georgian firm listed at a Baku address), and either is
   * the country a notice may print.
   */
  readonly nationality: string | null;
  readonly practice: string | null;
  /** `YYYY-MM-DD`; null when the list does not say. */
  readonly from: string | null;
  /** `YYYY-MM-DD`; null while the debarment is ongoing. */
  readonly until: string | null;
}

interface Spelling {
  readonly key: string;
  readonly grams: ReadonlySet<string>;
  /** `looseFirmKey`: the same core name once generic words are set aside. */
  readonly loose: string;
}

export interface PreparedSanction {
  readonly entry: RadarSanction;
  readonly spellings: readonly Spelling[];
}

/**
 * Keys shorter than this are compared for equality only, and below
 * `MIN_KEY_LENGTH` not at all: "AO" or "UZ" names nobody.
 */
const FUZZY_KEY_LENGTH = 6;
const MIN_KEY_LENGTH = 4;
/**
 * A similar name is shown for a person to check, never as a match. 0.9 on
 * trigrams keeps "HEBEI CONSTRUCTION GROUP" next to "HEBEI CONSTRUCTION
 * GROUP CORP" and off "HEBEI ROAD CONSTRUCTION"; OpenSanctions finds anything
 * below about 0.8 floods the review queue with namesakes.
 */
export const SIMILAR_NAME_SCORE = 0.9;

function spelling(name: string): Spelling | null {
  const key = nameKey(name);
  return key.length < MIN_KEY_LENGTH
    ? null
    : { key, grams: trigrams(key), loose: looseFirmKey(name) };
}

/**
 * Every spelling a list entry goes by. Lists append a registration number or
 * a short name in brackets ("Royal Dizayn Loyiha (TIN No. 300898378)",
 * "Hebei Construction Group Corporation Limited (\"Hebei Construction\")"),
 * which no award notice prints, so the name without the brackets counts
 * too. The IDB file writes a missing alias as the text "NULL".
 */
export function entrySpellings(entry: Pick<RadarSanction, 'name' | 'aliases'>): string[] {
  const bare = entry.name.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const aliases = entry.aliases.filter(
    (alias) => alias.trim() !== '' && alias.trim().toUpperCase() !== 'NULL',
  );
  return [...new Set([entry.name, bare, ...aliases])];
}

/** Whether a name is long enough to screen: a shorter key ("AO", "UZ") names nobody, so it is not checked. */
export function screenable(name: string): boolean {
  return spelling(name) !== null;
}

export function prepareRadarSanctions(entries: readonly RadarSanction[]): PreparedSanction[] {
  return entries.map((entry) => ({
    entry,
    spellings: entrySpellings(entry).flatMap((name) => spelling(name) ?? []),
  }));
}

export interface ParticipantMatch {
  readonly entry: RadarSanction;
  /** 1 for the same name once legal forms and transliteration are set aside. */
  readonly score: number;
  /**
   * Whether the notice's country is the list's address or nationality; null
   * when either side is silent.
   */
  readonly sameCountry: boolean | null;
  /** Whether the debarment covered `date` (the award or notice date). */
  readonly debarredOnDate: boolean | null;
  /** Whether it covers `today`. */
  readonly debarredToday: boolean;
}

function countryKey(country: string | null): string {
  return (country ?? '').toLowerCase().replace(/[^a-z]/g, '');
}

function sameCountry(participant: string | null, entry: RadarSanction): boolean | null {
  const mine = countryKey(participant);
  const theirs = [entry.country, entry.nationality].map(countryKey).filter((key) => key !== '');
  return mine === '' || theirs.length === 0 ? null : theirs.includes(mine);
}

/**
 * How many listed firms give `country` as address or nationality: context on
 * the country's record (TenderRadar's R17), never a signal. A firm on both
 * lists (the IDB's and the Bank's own) counts once. Null without a country.
 */
export function listedFrom(
  entries: readonly PreparedSanction[],
  country: string | null,
): number | null {
  if (countryKey(country) === '') {
    return null;
  }
  const firms = entries
    .filter(({ entry }) => sameCountry(country, entry) === true)
    .map(({ entry, spellings }) => spellings[0]?.key ?? entry.id);
  return new Set(firms).size;
}

function covers(entry: RadarSanction, date: string): boolean {
  return (
    (entry.from === null || entry.from <= date) && (entry.until === null || entry.until >= date)
  );
}

/**
 * The list entries a participant's name comes close to, best first. An
 * entry that ended before the notice date and before today bars nobody here.
 */
/**
 * Whether two trigram sets of these sizes can reach SIMILAR_NAME_SCORE: Jaccard
 * is at most the smaller over the larger, so the rest of the list is skipped
 * unscored (half of P169943's radar run went to scoring it, 2026-12-04).
 */
function closeInSize(left: number, right: number): boolean {
  return Math.min(left, right) >= SIMILAR_NAME_SCORE * Math.max(left, right);
}

export function matchParticipant(
  participant: { readonly name: string; readonly country: string | null },
  entries: readonly PreparedSanction[],
  dates: { readonly on: string | null; readonly today: string },
): ParticipantMatch[] {
  const own = spelling(participant.name);
  if (own === null) {
    return [];
  }
  const matches: ParticipantMatch[] = [];
  for (const { entry, spellings } of entries) {
    let best = 0;
    for (const listed of spellings) {
      const score =
        listed.key === own.key
          ? 1
          : own.key.length < FUZZY_KEY_LENGTH || listed.key.length < FUZZY_KEY_LENGTH
            ? 0
            : closeInSize(own.grams.size, listed.grams.size)
              ? gramSimilarity(own.grams, listed.grams)
              : 0;
      // The same core name ("Cosmos Yatırım Holding A.Ş.", "COSMOS YATIRIM A.S.") is a similar name.
      const core = listed.loose === own.loose ? SIMILAR_NAME_SCORE : 0;
      best = Math.max(best, score, core);
    }
    if (best < SIMILAR_NAME_SCORE) {
      continue;
    }
    const debarredOnDate = dates.on === null ? null : covers(entry, dates.on);
    const debarredToday = covers(entry, dates.today);
    if (debarredOnDate === false && !debarredToday) {
      continue;
    }
    matches.push({
      entry,
      score: Math.round(best * 100) / 100,
      sameCountry: sameCountry(participant.country, entry),
      debarredOnDate,
      debarredToday,
    });
  }
  const bank = (match: ParticipantMatch): number =>
    match.entry.source === WORLD_BANK_SANCTIONS ? 1 : 0;
  return matches.sort((left, right) => right.score - left.score || bank(right) - bank(left));
}
