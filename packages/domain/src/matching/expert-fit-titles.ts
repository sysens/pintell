import { seatForPosition } from './expert-seats.js';

/**
 * What the titles of a position and of a profile say: their distinguishing
 * words, the alternatives a position accepts, and the specialty a position's
 * years are counted in.
 */

/** Words every title carries and none distinguishes. */
export const GENERIC_TITLE_WORDS: ReadonlySet<string> = new Set(
  (
    'engineer specialist expert senior junior international national key consultant officer ' +
    'and or of the for in no инженер специалист эксперт по и'
  ).split(' '),
);

/**
 * A word without the endings that only change its part of speech, so that a
 * hydrogeologist answers "hydrogeology", an economist "economics" and a
 * structural engineer "structures". A stem too short to tell words apart is
 * left alone.
 */
function stem(word: string): string {
  const singular = word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word;
  const base = singular.replace(/(?:ist|ical|ic|al|y|e)$/u, '');
  return base.length >= 5 ? base : singular;
}

const standFor = (
  shorts: readonly string[],
  meant: readonly string[],
): [string, readonly string[]][] => shorts.map((short) => [short, meant]);

/**
 * The abbreviations titles are written in, as the words they stand for: an
 * "HSE Manager" is a health, safety and environment manager, and no word of
 * the title says so.
 */
const ABBREVIATIONS: ReadonlyMap<string, readonly string[]> = new Map([
  ...standFor(
    ['hse', 'ehs', 'hsse', 'hseq', 'qhse', 'sheq'],
    ['health', 'safety', 'environmental'],
  ),
  ...standFor(['ohs', 'osh', 'whs'], ['health', 'safety']),
  ...standFor(['qa', 'qc', 'qaqc'], ['quality']),
]);

/** The words of `text` that `skipped` does not hold, lower-case, stemmed, each once. */
export function distinctWords(text: string, skipped: ReadonlySet<string>): string[] {
  const found = text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1 && !skipped.has(word) && !/^k?e?\d+$/u.test(word))
    .flatMap((word) => ABBREVIATIONS.get(word) ?? [word])
    .map(stem);
  return [...new Set(found)];
}

/** The distinguishing words of a title, lower-case and stemmed. */
export function titleWords(title: string): string[] {
  return distinctWords(title, GENERIC_TITLE_WORDS);
}

/**
 * The titles a position accepts, as the document wrote them: see
 * `titleAlternatives`. A part that names no job ("Expert") is left out.
 */
export function writtenAlternatives(title: string): string[] {
  const plain = title.replace(/\([^)]*\)/gu, ' ');
  return (titleWords(plain).length === 0 ? title : plain)
    .split(/[/;]|(?<!\p{L})(?:or|или)(?!\p{L})/iu)
    .map((part) => part.trim())
    .filter((part) => titleWords(part).length > 0);
}

/**
 * The titles a position accepts, each as its distinguishing words. A slash, a
 * semicolon or an "or" names alternatives ("Structural/Civil Engineer", "Site
 * Supervisor / Road Inspector"): either fills the seat. What stands in
 * brackets says where or for what ("(ALC in Balkhi district)"), not who —
 * unless the brackets are all the title has.
 */
export function titleAlternatives(title: string): string[][] {
  return writtenAlternatives(title).map(titleWords);
}

/** Half of a title's words: "Senior Bridge Design Engineer" fits a "Bridge Engineer". */
export function fits(wanted: readonly string[], shown: ReadonlySet<string>): boolean {
  return wanted.filter((word) => shown.has(word)).length * 2 >= wanted.length;
}

/** What a title says: its words and the seat the seat rules file it under. */
export interface TitleReading {
  readonly words: ReadonlySet<string>;
  readonly seat: string | null;
}

const TITLE_MEMORY_LIMIT = 50_000;
const titleMemory = new Map<string, TitleReading>();

/**
 * A title, read once and remembered: a seat's few thousand experts repeat the
 * same titles, and each is held against every position of a search.
 */
export function readTitle(title: string): TitleReading {
  const remembered = titleMemory.get(title);
  if (remembered !== undefined) {
    return remembered;
  }
  if (titleMemory.size >= TITLE_MEMORY_LIMIT) {
    titleMemory.clear();
  }
  const reading = { words: new Set(titleWords(title)), seat: seatForPosition(title) };
  titleMemory.set(title, reading);
  return reading;
}

/** The seats of who leads a team: what a title names beside them is the discipline. */
const LEAD_SEATS: ReadonlySet<string> = new Set([
  'team-leader-project-manager',
  'deputy-team-leader',
]);

/**
 * The specialty a position's years are counted in. "Team Leader / Senior
 * Highway Engineer" leads a highway team: its specialty is the highway
 * engineer's, and years as a project manager elsewhere are not years in it.
 * A title that names the lead alone has the lead's own specialty.
 *
 * An engagement is in it by the words of its title. Its seat tells only for
 * the lead, whose titles are few and mean one thing ("Project Manager",
 * "Team Leader", "Главный инженер проекта"): the other seats take in more
 * than one profession — the laboratory seat a medical laboratory, the
 * environmental and social seat an ecologist beside a resettlement
 * specialist — and their years are not each other's.
 */
export interface Specialty {
  readonly seats: ReadonlySet<string>;
  readonly alternatives: readonly (readonly string[])[];
}

export function specialtyOf(title: string): Specialty {
  const parts = writtenAlternatives(title).map((part) => ({
    words: titleWords(part),
    seat: seatForPosition(part),
  }));
  const disciplines = parts.filter((part) => part.seat === null || !LEAD_SEATS.has(part.seat));
  const chosen = disciplines.length > 0 ? disciplines : parts;
  return {
    seats: new Set(
      chosen.flatMap((part) =>
        part.seat !== null && LEAD_SEATS.has(part.seat) ? [part.seat] : [],
      ),
    ),
    alternatives: chosen.map((part) => part.words),
  };
}

/** Whether an engagement of this title was held in the specialty. */
export function inSpecialty(title: string, specialty: Specialty): boolean {
  const reading = readTitle(title);
  return (
    (reading.seat !== null && specialty.seats.has(reading.seat)) ||
    specialty.alternatives.some((wanted) => fits(wanted, reading.words))
  );
}
