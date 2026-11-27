import type { PositionAssessment, PositionProfile } from '@pintell/contracts';

import { foldCase } from '../../text/fold.js';
import { isUsable } from '../grounding.js';
import {
  compareText,
  type DisplaySelection,
  preferred,
  sameReading,
  type StoredRow,
} from './display.js';

/**
 * Which stored positions a vendor is shown, and how the parts of one position
 * become one.
 *
 * A Request for Proposals states a position in parts: the Data Sheet gives its
 * points ("Position K-1: Team Leader/Engineer's Representative"), a staffing
 * table its person-months ("Team Leader / Engineer's Representative (TL/ER)",
 * under "Key Staff"), the Terms of Reference what the person must bring. Each
 * part is stored as it was read, under its own verified quote; here the parts
 * that name one seat are shown as one — the first, completed by the others.
 */

/**
 * What a reading states about a position beyond its title. One document may
 * state these in different places (its Data Sheet, its Terms of Reference).
 */
export interface PositionFacts extends PositionProfile {
  roleSlug: string | null;
  minimumQualifications: string | null;
  personMonths: number | null;
  assessment: PositionAssessment | null;
}

/** One statement of a position, with whichever of its facts the caller holds. */
export interface PositionPart extends Partial<PositionFacts> {
  readonly title: string;
  /** The document's own words the part was read from, when the caller holds them. */
  readonly evidenceQuote?: string | null;
}

/** A stored position, with whichever of its facts the caller selected. */
export interface StoredPositionRow extends StoredRow, PositionPart {}

/**
 * The facts a null stands for silence in — every one but `isTeamLeader`, which
 * is a plain no until some row says yes. `satisfies` holds the list to the
 * facts' own names; the test holds it to all of them.
 */
export const COMPLETABLE_POSITION_FACTS = [
  'roleSlug',
  'minimumQualifications',
  'personMonths',
  'assessment',
  'code',
  'staffGroup',
  'isKeyExpert',
  'expertOrigin',
  'maxPoints',
  'education',
  'generalExperienceYears',
  'specificExperienceYears',
  'specificExperience',
  'similarAssignments',
  'similarAssignmentYears',
  'languageRequirements',
] as const satisfies readonly Exclude<keyof PositionFacts, 'isTeamLeader'>[];

/** The facts that say which seat a row is about, rather than anything of the seat. */
const SEAT_LABELS: ReadonlySet<string> = new Set(['roleSlug', 'staffGroup', 'isKeyExpert']);

/**
 * `kept` with every fact it leaves unsaid taken from `restatement`. Only the
 * facts: the quote, the source document and the row's identity stay `kept`'s,
 * and nothing `kept` states is ever replaced.
 */
function completed<P extends PositionPart>(kept: P, restatement: P): P {
  const held: Partial<PositionFacts> = kept;
  const stated: Partial<PositionFacts> = restatement;
  const filled = Object.fromEntries(
    COMPLETABLE_POSITION_FACTS.filter(
      (fact) => held[fact] === null && stated[fact] !== null && stated[fact] !== undefined,
    ).map((fact) => [fact, stated[fact]]),
  );
  const leads = held.isTeamLeader === false && stated.isTeamLeader === true;
  return { ...kept, ...filled, ...(leads ? { isTeamLeader: true } : {}) };
}

/** An abbreviation in brackets, "(TL/ER)" or "(QS)" — not a numeral "(II)", not a word "(Roads)". */
const ABBREVIATION = /\((?![IVX\d\s]+\))\s*[\p{Lu}\d][\p{Lu}\d/.\- ]{0,11}\)/gu;

const singular = (word: string): string =>
  word.length > 4 && word.endsWith('s') && !word.endsWith('ss') && !word.endsWith("'s")
    ? word.slice(0, -1)
    : word;

/** One label however a part of the document spaces or capitalises it. */
const label = (text: string): string => foldCase(text.replace(/\s+/gu, ' ').trim());

/**
 * The name a seat goes by, whichever part of a document prints it: a table
 * cell and a heading rarely agree on capitals, on the spaces around a slash,
 * on quotation marks, on the abbreviation in brackets or on the plural
 * ("Material Engineer", "Materials Engineer (ME)"). For comparing only —
 * numbered seats stay apart ("Land Surveyor no.1", "Land Surveyor no.2").
 */
export function seatName(title: string): string {
  const plain = title
    .replace(ABBREVIATION, ' ')
    .replace(/["“”„«»]/gu, ' ')
    .replace(/[’‘`]/gu, "'")
    .replace(/\s*\/\s*/gu, '/');
  return label(plain).split(' ').map(singular).join(' ');
}

/** A seat's number, "no. 1" or "#2": what tells two seats of one name apart. */
const SEAT_NUMBER = /\s+(?:no\.?\s*|#)?\d+$/u;

/** A title or a quote as bare words, so that one name can be found inside the other. */
const words = (text: string): string =>
  seatName(text)
    .replace(/[^\p{L}\p{N}/' ]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();

/** Whether a quote prints two names side by side, in either order. */
function printsTogether(quote: string | null | undefined, one: string, other: string): boolean {
  if (quote === null || quote === undefined) {
    return false;
  }
  const text = ` ${words(quote)} `;
  return text.includes(` ${one} ${other} `) || text.includes(` ${other} ${one} `);
}

interface Seat<P> {
  readonly name: string;
  /** The team list the seat stands in; null until a part names one. */
  list: string | null;
  /** Key or non-key; null until a part says. */
  key: boolean | null;
  /** The parts that name it, each with its place in the reading. */
  readonly parts: { readonly part: P; readonly place: number }[];
}

/**
 * The parts of one reading, joined into the seats they name, in the order the
 * reading first named each.
 *
 * Two parts name one seat when their names agree (`seatName`) and neither
 * contradicts the other: a design team and a supervision team may each need
 * an Environmental Expert, and a tender may want a key Quantity Surveyor and a
 * non-key one, so parts in different team lists, or one key and one not, stay
 * apart. A part that names no list completes the one seat it does not
 * contradict. Where it could belong to several it joins none: it is kept as a
 * seat of its own if it states anything, and left out if it only repeats the
 * name — a third "Quantity Surveyor" nobody asked for would be a seat the
 * tender does not have. Nor is a name the document gives to a seat it describes
 * elsewhere a seat of its own (`restates`).
 */
export function joinPositionParts<P extends PositionPart>(
  parts: readonly P[],
): { readonly rows: P[]; readonly dropped: number } {
  const seats: Seat<P>[] = [];
  let dropped = 0;
  const placed = parts.map((part, place) => ({
    part,
    place,
    list: part.staffGroup === null || part.staffGroup === undefined ? null : label(part.staffGroup),
  }));
  // Parts that name their list first: they say how many seats a name has.
  const order = placed.toSorted(
    (left, right) =>
      Number(left.list === null) - Number(right.list === null) || left.place - right.place,
  );
  for (const { part, place, list } of order) {
    const name = seatName(part.title);
    const key = part.isKeyExpert ?? null;
    const fits = seats.filter(
      (seat) =>
        seat.name === name &&
        (seat.list === null || list === null || seat.list === list) &&
        (seat.key === null || key === null || seat.key === key),
    );
    const sameList = fits.filter((seat) => seat.list === list);
    const seat = sameList.length === 1 ? sameList[0] : fits.length === 1 ? fits[0] : undefined;
    if (seat !== undefined) {
      seat.list ??= list;
      seat.key ??= key;
      seat.parts.push({ part, place });
    } else if (fits.length === 0 || statesAnything(part)) {
      seats.push({ name, list, key, parts: [{ part, place }] });
    } else {
      dropped += 1;
    }
  }
  const restated = new Set(seats.filter((seat) => restates(seat, seats)));
  for (const seat of restated) {
    dropped += seat.parts.length;
  }
  const rows = seats
    .filter((seat) => !restated.has(seat))
    .map((seat) => seat.parts.toSorted((left, right) => left.place - right.place))
    .sort((left, right) => (left[0]?.place ?? 0) - (right[0]?.place ?? 0))
    .map((members) => members.map((member) => member.part).reduce(completed));
  return { rows, dropped };
}

/**
 * Whether a seat nothing is said about only names, a second time, a seat the
 * document does describe. Two signs, both the document's own: its name is one
 * of those a longer title joins or numbers (a footnote's "Road Inspector"
 * beside "Site Supervisor / Road Inspector no. 1"), or the document prints it
 * next to the other name where that seat's requirements are stated ("… for the
 * Project Scheduling/Control Expert Project Planning/Monitoring/Reporting
 * Expert (PMRE)"). A name merely mentioned in another seat's sentence is not
 * one: "a Hydrologist and a Geologist" are two seats.
 */
function restates<P extends PositionPart>(bare: Seat<P>, seats: readonly Seat<P>[]): boolean {
  if (bare.parts.some(({ part }) => statesAnything(part))) {
    return false;
  }
  const name = words(bare.name);
  return seats.some((seat) => {
    const other = words(seat.name);
    if (seat === bare || other === name) {
      return false;
    }
    return (
      other.split('/').some((one) => one.replace(SEAT_NUMBER, '') === name) ||
      seat.parts.some(
        ({ part }) => statesAnything(part) && printsTogether(part.evidenceQuote, name, other),
      )
    );
  });
}

function statesAnything(part: PositionPart): boolean {
  const stated: Partial<PositionFacts> = part;
  return (
    stated.isTeamLeader === true ||
    COMPLETABLE_POSITION_FACTS.some(
      (fact) => !SEAT_LABELS.has(fact) && stated[fact] !== null && stated[fact] !== undefined,
    )
  );
}

/**
 * Expert positions to show. Per seat name, the preferred reading that names it
 * (a document's over the notice's, then the newest run, then the deepest
 * layer) and that reading's parts, joined into seats (`joinPositionParts`).
 * That is still one reading of one pass: nothing is joined across layers or
 * runs.
 */
export function selectDisplayPositions<P extends StoredPositionRow>(
  rows: readonly P[],
): DisplaySelection<P> {
  const usable = rows.filter((row) => isUsable(row.grounding)).sort(preferred);
  const leads = new Map<string, P>();
  const read = usable.filter((row) => {
    const name = seatName(row.title);
    const lead = leads.get(name) ?? row;
    leads.set(name, lead);
    return sameReading(lead, row);
  });
  const fingerprint = (row: P): string =>
    `${label(row.staffGroup ?? '')}\u{1}${seatName(row.title)}`;
  const chosen = joinPositionParts(read).rows.sort(
    (left, right) =>
      Number(right.isMandatory) - Number(left.isMandatory) ||
      compareText(fingerprint(left), fingerprint(right)),
  );
  return {
    rows: chosen,
    notFound: rows.filter((row) => row.grounding === 'not_found').length,
    valueMismatch: rows.filter((row) => row.grounding === 'value_mismatch').length,
    superseded: usable.length - chosen.length,
  };
}
