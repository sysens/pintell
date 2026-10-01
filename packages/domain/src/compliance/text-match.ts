import { foldCase } from '../text/fold.js';

/**
 * Whether a declared text meets a required one — for record filters such as
 * `certificates.name == 'ISO 9001'` or `contracts.country == 'Uzbekistan'`.
 *
 * Exact equality failed a vendor who typed "ISO 9001:2015" against a tender
 * asking for "ISO 9001": a false failure, the one error that costs a bidder a
 * tender. The rule here errs the other way — towards `undecided`, never
 * towards a wrong `mismatch`:
 *
 * - equal once case, spacing and punctuation are ignored → `match`;
 * - every word of the requirement in the declaration ("ISO 9001" in "ISO
 *   9001:2015", "Uzbekistan" in "Republic of Uzbekistan"), or its code
 *   written without spaces ("ISO9001") → `match`;
 * - both name a standard number and the numbers differ ("ISO 9001" against
 *   "ISO 14001") → `mismatch`; a declaration naming no number at all against
 *   a numbered standard → `undecided`;
 * - some words shared, not all ("ISO 9001:2015" asked, "ISO 9001" declared:
 *   which edition?) → `undecided`;
 * - nothing in common ("Kazakhstan" against "Uzbekistan") → `mismatch`.
 */
export type TextMatch = 'match' | 'mismatch' | 'undecided';

/** Words that make two different names look related. */
const FILLER = new Set([
  'a',
  'an',
  'and',
  'at',
  'by',
  'for',
  'in',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
]);

function words(text: string): string[] {
  return foldCase(text.normalize('NFKC'))
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');
}

/** The first number written in the text — a standard's own number ("9001" of "ISO 9001:2015"). */
function firstNumber(list: readonly string[]): string | null {
  for (const word of list) {
    const digits = /\d+/.exec(word)?.[0];
    if (digits !== undefined) {
      return digits;
    }
  }
  return null;
}

export function matchText(declared: string, required: string): TextMatch {
  const have = words(declared);
  const want = words(required);
  const haveCompact = have.join('');
  const wantCompact = want.join('');
  if (haveCompact === wantCompact) {
    return 'match';
  }
  const haveSet = new Set(have);
  const meaningful = want.filter((word) => !FILLER.has(word));
  if (meaningful.length > 0 && meaningful.every((word) => haveSet.has(word))) {
    return 'match';
  }
  // A code written without its spaces: "ISO9001" in "ISO 9001:2015". Only for
  // codes — letters alone would find "uk" inside "ukraine".
  if (/\d/.test(wantCompact) && haveCompact.includes(wantCompact)) {
    return 'match';
  }
  const haveNumber = firstNumber(have);
  const wantNumber = firstNumber(want);
  if (haveNumber !== null && wantNumber !== null && haveNumber !== wantNumber) {
    return 'mismatch';
  }
  // "Quality management certificate" against "ISO 9001": it names no
  // standard, so it may well be the one asked for.
  if (wantNumber !== null && haveNumber === null) {
    return 'undecided';
  }
  return meaningful.some((word) => haveSet.has(word)) ? 'undecided' : 'mismatch';
}
