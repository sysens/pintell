import { firmCountry, type FirmName, firmName } from './firm-names.js';

/** One spelling of a bidder as the awards print it, with how often. */
export interface FirmAppearance {
  /** The stored `companyNameKey` of the spelling. */
  readonly nameKey: string;
  readonly name: string;
  readonly country: string | null;
  /** Bidder rows that print this spelling with this country. */
  readonly rows: number;
}

/** A name key whose company is another key's: `nameKey` → `firmKey`. */
export interface FirmAlias {
  readonly nameKey: string;
  readonly firmKey: string;
}

interface Spelling {
  readonly nameKey: string;
  readonly firm: FirmName;
  readonly countries: ReadonlySet<string>;
  readonly rows: number;
}

interface Firm {
  readonly members: Spelling[];
  readonly countries: Set<string>;
  /** Where every member's dropped forms exist; null while none says. */
  places: Set<string> | null;
  readonly fulls: Set<string>;
}

/**
 * A name left with one short word once its legal form is gone ("AVT", "KBM")
 * is too thin to join on by itself: it also needs a country known on both
 * sides. Spellings that differ only in script or punctuation always join.
 */
const MIN_SINGLE_WORD = 5;

function distinctive(core: string): boolean {
  return core.includes(' ') || core.length >= MIN_SINGLE_WORD;
}

/** Unknown on either side is no evidence against; known on both must share a value. */
function agree<T>(left: ReadonlySet<T>, right: ReadonlySet<T>): boolean {
  if (left.size === 0 || right.size === 0) {
    return true;
  }
  return [...left].some((value) => right.has(value));
}

function fits(spelling: Spelling, firm: Firm): boolean {
  if (firm.fulls.has(spelling.firm.full)) {
    return agree(spelling.countries, firm.countries);
  }
  const located = spelling.countries.size > 0 && firm.countries.size > 0;
  return (
    agree(spelling.countries, firm.countries) &&
    agree(new Set(spelling.firm.places ?? []), firm.places ?? new Set()) &&
    (distinctive(spelling.firm.core) || located)
  );
}

function join(firm: Firm, spelling: Spelling): void {
  firm.members.push(spelling);
  spelling.countries.forEach((country) => firm.countries.add(country));
  const places = spelling.firm.places;
  if (places !== null) {
    const known = firm.places;
    firm.places = new Set(known === null ? places : places.filter((place) => known.has(place)));
  }
  firm.fulls.add(spelling.firm.full);
}

function heavierFirst(left: Spelling, right: Spelling): number {
  return right.rows - left.rows || left.nameKey.localeCompare(right.nameKey);
}

/**
 * One core's spellings as firms. Spellings with a country go first, heaviest
 * first; each joins the one firm it fits, and a spelling that fits two stays
 * alone rather than guess. A spelling without a country therefore joins only
 * when its core names one firm.
 */
function firmsOf(spellings: readonly Spelling[]): Firm[] {
  const known = spellings.filter((spelling) => spelling.countries.size > 0).sort(heavierFirst);
  const unknown = spellings.filter((spelling) => spelling.countries.size === 0).sort(heavierFirst);
  const firms: Firm[] = [];
  for (const spelling of [...known, ...unknown]) {
    const fitting = firms.filter((firm) => fits(spelling, firm));
    const [only] = fitting;
    if (only !== undefined && fitting.length === 1) {
      join(only, spelling);
    } else {
      const firm: Firm = {
        members: [],
        countries: new Set(),
        places: null,
        fulls: new Set(),
      };
      join(firm, spelling);
      firms.push(firm);
    }
  }
  return firms;
}

/** Each name key with its most printed spelling, every country it was printed with and its weight. */
function spellingsOf(appearances: readonly FirmAppearance[]): Spelling[] {
  const byKey = new Map<
    string,
    { names: Map<string, number>; countries: Set<string>; rows: number }
  >();
  for (const appearance of appearances) {
    const entry = byKey.get(appearance.nameKey) ?? {
      names: new Map<string, number>(),
      countries: new Set<string>(),
      rows: 0,
    };
    entry.names.set(appearance.name, (entry.names.get(appearance.name) ?? 0) + appearance.rows);
    const country = firmCountry(appearance.country);
    if (country !== null) {
      entry.countries.add(country);
    }
    entry.rows += appearance.rows;
    byKey.set(appearance.nameKey, entry);
  }
  return [...byKey].map(([nameKey, entry]) => {
    const [name = nameKey] = [...entry.names]
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
      .map(([spelling]) => spelling);
    return { nameKey, firm: firmName(name), countries: entry.countries, rows: entry.rows };
  });
}

/**
 * Which name keys are one firm (docs/ARCHITECTURE.md, "One firm, many
 * spellings"). Spellings merge when their cores match (`firmName`: script,
 * accents, punctuation, "GRUP"/"GROUP", "kh"/"h" and the legal form at either
 * end do not count) and nothing says they differ: known countries must share
 * one, dropped legal forms must exist in a common jurisdiction ("GmbH" and
 * "SAS" do not), and a core of one short word needs a country on both sides.
 * Words are never reordered: "Soft Plus" and "Plus Soft" stay two firms.
 *
 * Each firm is named by its most printed key (ties: the smaller key), so the
 * result maps every other member to it; keys that merge with nothing are left
 * out. The same appearances give the same aliases in any order.
 */
export function mergeFirms(appearances: readonly FirmAppearance[]): FirmAlias[] {
  const byCore = new Map<string, Spelling[]>();
  for (const spelling of spellingsOf(appearances)) {
    if (spelling.firm.core === '') {
      continue;
    }
    const bucket = byCore.get(spelling.firm.core);
    if (bucket === undefined) {
      byCore.set(spelling.firm.core, [spelling]);
    } else {
      bucket.push(spelling);
    }
  }
  const aliases: FirmAlias[] = [];
  for (const spellings of byCore.values()) {
    if (spellings.length < 2) {
      continue;
    }
    for (const firm of firmsOf(spellings)) {
      const [head] = [...firm.members].sort(heavierFirst);
      for (const member of firm.members) {
        if (head !== undefined && member.nameKey !== head.nameKey) {
          aliases.push({ nameKey: member.nameKey, firmKey: head.nameKey });
        }
      }
    }
  }
  return aliases.sort((left, right) => left.nameKey.localeCompare(right.nameKey));
}
