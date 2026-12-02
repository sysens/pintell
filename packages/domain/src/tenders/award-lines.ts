import type { MoneyPart } from '@pintell/contracts';

import { moneyParts, normaliseAmount } from './award-money.js';
import { decodeEntities } from './text.js';

export { normaliseAmount } from './award-money.js';

/**
 * Line-level reading for the award parser: the flattened notice as lines, and
 * the label, date and money readers that walk them.
 */

/** Where two labels are listed, the second is the Small Assignment template's spelling. */
export const AWARD_DATE_LABELS = [
  'date notification of award issued',
  'contract signature date',
] as const;
export const DURATION_LABEL = 'duration of contract';
/** `awarded firm` covers both `Awarded Firm(s):` and `Awarded Firm/Individual:`. */
export const AWARDED_LABELS = ['awarded bidder', 'awarded firm'] as const;
/**
 * Goods and works notices print `Evaluated Bidder(s)`; consulting notices
 * `Evaluated Firm(s)` and `Rejected Firm(s)`. Reading only the first put every
 * evaluated and rejected consultant into the winner's joint venture (625 of
 * 17,355 stored awards, December 2026).
 */
export const EVALUATED_LABELS = ['evaluated bidder', 'evaluated firm'] as const;
export const REJECTED_LABELS = ['rejected bidder', 'rejected firm'] as const;
export const OWNERSHIP_LABEL = 'beneficial ownership details';
export const REJECTION_REASON_LABEL = 'reason for rejection';

export type PriceField = 'bidPriceOpening' | 'evaluatedPrice' | 'contractPrice';

/** Checked in order; `signed contract price` must precede its suffix `contract price`. */
export const PRICE_LABELS: readonly (readonly [string, PriceField])[] = [
  ['bid price at opening', 'bidPriceOpening'],
  ['evaluated bid price', 'evaluatedPrice'],
  // Consulting notices name the evaluated price this way.
  ['final evaluation price', 'evaluatedPrice'],
  ['signed contract price', 'contractPrice'],
  ['contract price', 'contractPrice'],
];

/**
 * The Small Assignment template prints the price as three bare labels
 * (`Price:` / `Currency:` / `Amount:`) followed by the two values; only the
 * amount label is matched, because it immediately precedes them.
 */
export const AMOUNT_LABEL = 'amount';

/**
 * The body is a run of sections, each ending where the next begins.
 * `Beneficial Ownership Details` must be here though nobody reads it: it
 * repeats the winner's name in the same `NAME (id)` form and then lists
 * directors, so a parser that does not stop files shareholders as rival firms.
 */
export const SECTION_HEADINGS: readonly string[] = [
  ...AWARDED_LABELS,
  ...EVALUATED_LABELS,
  ...REJECTED_LABELS,
  OWNERSHIP_LABEL,
];

/**
 * Labels inside a bidder list, between one company and the next: not
 * terminators. Upstream interleaves each bidder's prices with the next bidder's
 * name, which is why reading "until the first price label" left the evaluated
 * list empty on 99.7% of the awards that name one. `Registry ID` sits between a
 * country and the next company and would otherwise be filed as an address.
 */
const RECORD_LABELS: readonly string[] = [
  ...PRICE_LABELS.map(([label]) => label),
  'evaluation scores',
  REJECTION_REASON_LABEL,
  'registry id',
];

/**
 * Labels that stand alone on their line, matched whole rather than as a
 * prefix: `price` as a prefix would read PRICEWATERHOUSECOOPERS as a label and
 * drop a firm that wins consulting contracts in this archive.
 */
const BARE_LABELS: ReadonlySet<string> = new Set([
  'price',
  'currency',
  AMOUNT_LABEL,
  'scores',
  'technical',
  'financial',
]);

export function isRecordLabel(lowered: string): boolean {
  return (
    RECORD_LABELS.some((label) => lowered.startsWith(label)) || BARE_LABELS.has(bareLabel(lowered))
  );
}

export function bareLabel(lowered: string): string {
  return lowered.replace(/:+$/, '').trim();
}

/**
 * Flattens the body into non-empty lines. Every tag becomes a line break
 * because the template encodes its label/value structure purely as markup
 * (`<b>Duration of Contract</b><br>30 Day(s)`); the display sanitiser collapses
 * whitespace and would merge every label into its neighbours.
 */
export function toLines(noticeText: string): string[] {
  const text = decodeEntities(noticeText.replace(/<[^>]*>/g, '\n'));
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/[ \t\f\v\xa0]+/g, ' ').trim())
    .filter((line) => line !== '');
}

/**
 * The value a label introduces: the rest of the label's own line when there is
 * one ("Duration of Contract: 30 Day(s)"), else the first following line that
 * is not a format hint like "(YYYY/MM/DD)" and not another label.
 */
export function valueAfter(
  lines: readonly string[],
  index: number,
  label: string,
  maxAhead: number,
): string | null {
  const isHint = (text: string): boolean => text.startsWith('(') && text.endsWith(')');
  const inline = (lines[index] ?? '')
    .slice(label.length)
    .replace(/^[\s:]+/, '')
    .trim();
  if (inline !== '' && !isHint(inline)) {
    return inline;
  }
  for (const candidate of lines.slice(index + 1, index + 1 + maxAhead)) {
    if (isHint(candidate)) {
      continue;
    }
    return candidate.endsWith(':') ? null : candidate;
  }
  return null;
}

const DATE_RE = /(\d{4})[/-](\d{1,2})[/-](\d{1,2})/;

/** The first valid `YYYY/MM/DD` on the label's line or the three after it, as `YYYY-MM-DD`. */
export function findDate(lines: readonly string[], index: number): string | null {
  for (const line of lines.slice(index, index + 4)) {
    const match = DATE_RE.exec(line);
    if (match === null) {
      continue;
    }
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const probe = new Date(Date.UTC(year, month - 1, day));
    const valid =
      probe.getUTCFullYear() === year &&
      probe.getUTCMonth() === month - 1 &&
      probe.getUTCDate() === day;
    return valid ? probe.toISOString().slice(0, 10) : null;
  }
  return null;
}

const MONEY_RE = /([A-Z]{3})?\s*(\d[\d,.]*)/;
const MONEY_AT_START = /^([A-Z]{3})?\s*(\d[\d,.]*)/;

export function looksLikeMoney(line: string): boolean {
  return MONEY_AT_START.test(line);
}

/**
 * Currency code and amount for a price label, which may sit on the next two
 * lines, and every part of the value when the price is in several currencies
 * (`USD 9,526,957.95; UZS 20,732,732,614.47`): the code and amount are the
 * first part's, as before parts were read.
 */
export function findMoney(
  lines: readonly string[],
  index: number,
): { currency: string | null; amount: string | null; parts: MoneyPart[] } {
  for (let offset = 0; offset < 3; offset += 1) {
    const line = lines[index + offset];
    if (line === undefined) {
      break;
    }
    const lowered = line.toLowerCase();
    // Strip the label so "Evaluated Bid Price" cannot be read as a number.
    const label =
      offset === 0 ? PRICE_LABELS.find(([candidate]) => lowered.startsWith(candidate)) : undefined;
    const value = label === undefined ? line : line.slice(label[0].length);
    const match = MONEY_RE.exec(value);
    const currency = match?.[1] ?? null;
    const amount = normaliseAmount(match?.[2] ?? '');
    if (currency !== null || amount !== null) {
      return { currency, amount, parts: moneyParts(value) };
    }
  }
  return { currency: null, amount: null, parts: [] };
}

/**
 * `Kyrgyzstan Som (Kyrgyzstan Som)` -> `Kyrgyzstan Som`. Only an exact echo is
 * dropped; a bracket that says something else carries information.
 */
export function cleanCurrencyName(value: string): string {
  const text = value.trim();
  const match = /^(.*?)\s*\((.*)\)$/.exec(text);
  const head = match?.[1]?.trim();
  const inner = match?.[2]?.trim();
  const echo = head !== undefined && head.toLowerCase() === inner?.toLowerCase();
  return (echo ? head : text).slice(0, 64);
}
