import { daysBetween } from './dates.js';
import type { RadarNotice } from './inputs.js';
import { methodKind, type MethodKind } from './methods.js';
import { titleWords } from './similarity.js';
import { memo } from './notice-text.js';

/**
 * Whether two notices advertise the same assignment. The buyer's own package
 * number decides it where it can; titles only break ties.
 */

/**
 * Re-bid marks ("-RB", "/R2", " 2RB", "(2nd)", "re-tender"). A bare "/2" is
 * not one: P162263 numbers sub-packages "KSP-QCBS-02-1/-2/-3" and writes the
 * second "KSP-CQS-02/2".
 */
const RETENDER_SUFFIX =
  /(?:(?:\s*[/-]\s*|\s+)\d?(?:R|RB|RE|REBID|RT)\d*|\s*\(\s*\d(?:st|nd|rd|th)\b[^)]*\)|\s*-?\s*re-?(?:bid|tender|advertis\w*|launch\w*))\s*$/iu;
/** Method words in a reference ("…-CQS-02", "…/RFB/03"): a re-tender often changes them. */
const METHOD_TOKENS = new Set([
  'QCBS', 'CQS', 'QBS', 'FBS', 'LCS', 'CDS', 'DIR', 'INDV', 'IC', 'RFB', 'RFQ', 'ICB', 'NCB',
  'QS', 'RFP', 'SSS', 'SHOP', 'NS', 'CS', 'GO', 'CW', 'NC', 'W', 'G',
]); // prettier-ignore
const YEAR = /^(?:19|20)\d\d$/;

function withoutSuffix(reference: string | null): string {
  let value = (reference ?? '').trim();
  for (let pass = 0; pass < 2; pass += 1) {
    value = value.replace(RETENDER_SUFFIX, '');
  }
  return value;
}

/** Tokens of a reference: separators unified, leading zeros dropped ("KSP/QCBS/02-2" = "KSP-QCBS-2-2"). */
function tokens(reference: string): string[] {
  return reference
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((token) => token !== '')
    .map((token) => (/^\d+$/.test(token) ? String(Number(token)) : token));
}

/** The buyer's identifier of a package without a re-bid mark. */
export function packageKey(reference: string | null): string {
  return memo(packageKeys, reference ?? '', (value) => tokens(withoutSuffix(value)).join('-'));
}

const packageKeys = new Map<string, string>();
const referenceBases = new Map<string, string>();

/** The identifier with its method words left out: what stays when a re-tender changes method. */
export function referenceBase(reference: string | null): string {
  return memo(referenceBases, reference ?? '', (value) =>
    tokens(withoutSuffix(value))
      .filter((token) => !METHOD_TOKENS.has(token))
      .join('-'),
  );
}

function joined(
  title: string | null,
  pattern: RegExp,
  pick: (match: RegExpMatchArray) => string,
): string {
  return [...(title ?? '').matchAll(pattern)].map(pick).sort().join(',');
}

/** Firms' consulting, individuals and bids are different contracts even under one number. */
const CONTRACT_KINDS: Partial<Record<MethodKind, string>> = {
  consultant_competition: 'firm',
  qualification_selection: 'firm',
  individual: 'individual',
  price_competition: 'bids',
};

/** One notice's matching keys, worked out once: a project can hold hundreds of notices. */
export interface PreparedNotice {
  readonly notice: RadarNotice;
  readonly key: string;
  readonly base: string;
  /** The base without year tokens ("…/01-2024" and "…/01-2025" share it). */
  readonly undated: string;
  readonly suffix: boolean;
  readonly kind: string | undefined;
  /** Lot numbers: "Lot 1" and "Lot 2" under one number are two contracts. */
  readonly lots: string;
  readonly years: string;
  /** Every number in the title (lot, package, section). */
  readonly numbers: string;
  readonly words: ReadonlySet<string>;
}

export function prepare(notice: RadarNotice): PreparedNotice {
  const base = referenceBase(notice.bidReference);
  return {
    notice,
    key: packageKey(notice.bidReference),
    base,
    undated: base
      .split('-')
      .filter((token) => !YEAR.test(token))
      .join('-'),
    suffix: RETENDER_SUFFIX.test((notice.bidReference ?? '').trim()),
    kind: CONTRACT_KINDS[methodKind(notice.methodCode)],
    lots: joined(notice.title, /\blot\s*(?:no\.?\s*)?(\d+)/giu, (match) =>
      String(Number(match[1])),
    ),
    years: joined(notice.title, /\b(?:19|20)\d\d\b/g, (match) => match[0]),
    numbers: joined(notice.title, /\d+/g, (match) => String(Number(match[0]))),
    words: new Set(titleWords(notice.title)),
  };
}

/** The dates of each package number's award notices. */
export function awardDates(notices: readonly RadarNotice[]): Map<string, string[]> {
  const dates = new Map<string, string[]>();
  for (const notice of notices) {
    if (notice.noticeType === 'Contract Award' && notice.noticeDate !== null) {
      const key = packageKey(notice.bidReference);
      dates.set(key, [...(dates.get(key) ?? []), notice.noticeDate]);
    }
  }
  return dates;
}

/** Dice overlap of two word sets and the number of words they share. */
function overlap(
  left: ReadonlySet<string>,
  right: ReadonlySet<string>,
): { similarity: number; shared: number } {
  if (left.size === 0 || right.size === 0) {
    return { similarity: 0, shared: 0 };
  }
  let shared = 0;
  for (const word of left) {
    shared += right.has(word) ? 1 : 0;
  }
  return { similarity: (2 * shared) / (left.size + right.size), shared };
}

/** Days within which two near-identical titles without usable references are one assignment. */
const TITLE_ONLY_DAYS = 365;

/**
 * Whether `right` advertises again what `left` (the earlier) advertised. A
 * re-bid mark on the same package number decides it. Otherwise the package
 * must not have been awarded in between (KG/KRED/CS/2023/QCBS-01 was
 * awarded, then advertised as QCBS-001: a second contract, not a failed
 * round), and the same number must name the same thing; different numbers of
 * the buyer's own scheme are different packages, whatever the titles say.
 */
export function sameAssignment(
  left: PreparedNotice,
  right: PreparedNotice,
  awarded: ReadonlyMap<string, readonly string[]>,
): boolean {
  const kindsDiffer =
    left.kind !== undefined && right.kind !== undefined && left.kind !== right.kind;
  if (kindsDiffer || left.lots !== right.lots) {
    return false;
  }
  const sameNumber = left.key.length >= 4 && left.key === right.key;
  if (sameNumber && right.suffix) {
    return true;
  }
  const [from, to] = [left.notice.noticeDate ?? '', right.notice.noticeDate ?? ''];
  if ((awarded.get(left.key) ?? []).some((date) => date >= from && date <= to)) {
    return false;
  }
  if (sameNumber) {
    return true;
  }
  const { similarity, shared } = overlap(left.words, right.words);
  const days = daysBetween(from, to) ?? Infinity;
  const alike = (least: number) =>
    left.numbers === right.numbers && similarity >= least && days <= TITLE_ONLY_DAYS;
  if (left.base.length >= 4 && right.base.length >= 4) {
    // The method changed ("KSP-QCBS-02-2" then "KSP-CQS-02/2") or the year did ("…/01-2024" then
    // "…/01-2025"). Short titles share a word by chance ("Supply of vehicles", "Supply of office
    // furniture"): three at least.
    return (
      (left.undated === right.undated &&
        left.years === right.years &&
        similarity >= 0.35 &&
        shared >= 3) ||
      // The buyer numbered the new round on: "…-G-002" then "…-G-002/1" (a typo in the long title
      // aside), or "…/AF-2026-3" then "-4" under the very same title. TenderRadar's R4 found both
      // (2026); "AMP/C1/RFB/43" farm and "/54" small machinery stay two packages.
      (shared >= 6 &&
        ((renumbered(left.key, right.key) === 'appended' && alike(0.85)) ||
          (renumbered(left.key, right.key) === 'next' && alike(0.92))))
    );
  }
  return alike(0.92);
}

/** How `later` numbers on from `earlier`: a number added, or the last one moved up by one. */
function renumbered(earlier: string, later: string): 'appended' | 'next' | null {
  const [from, to] = [earlier.split('-'), later.split('-')];
  const last = to.at(-1) ?? '';
  if (!/^\d+$/.test(last)) {
    return null;
  }
  if (to.length === from.length + 1 && from.every((token, index) => token === to[index])) {
    return 'appended';
  }
  const previous = from.at(-1) ?? '';
  return to.length === from.length &&
    /^\d+$/.test(previous) &&
    Number(last) === Number(previous) + 1 &&
    from.slice(0, -1).every((token, index) => token === to[index])
    ? 'next'
    : null;
}
