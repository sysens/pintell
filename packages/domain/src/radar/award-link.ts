import type { RadarAward, RadarBidder, RadarInput } from './inputs.js';
import { referenceKey } from './notice-text.js';
import { referenceBase } from './retender-match.js';
import { titleSimilarity } from './similarity.js';

/**
 * The award(s) of a notice. An award notice is its own; an opportunity's
 * award is a later award notice of the same project with the same reference
 * (or the same base reference and a similar title: a re-tender's award
 * carries the suffix). No link is stored upstream, so none is guessed beyond
 * these.
 */
export function linkedAwards(input: RadarInput): RadarAward[] {
  if (input.ownAward !== null) {
    return [input.ownAward];
  }
  const { notice } = input;
  const key = referenceKey(notice.bidReference);
  if (key.length < 4) {
    return [];
  }
  const base = referenceBase(notice.bidReference);
  return input.projectAwards.filter((award) => {
    const other = award.notice;
    if ((other.noticeDate ?? '') < (notice.noticeDate ?? '')) {
      return false;
    }
    if (referenceKey(other.bidReference) === key) {
      return true;
    }
    return (
      base.length >= 4 &&
      referenceBase(other.bidReference) === base &&
      titleSimilarity(other.title, notice.title) >= 0.5
    );
  });
}

/** Distinct bids: a joint venture's members are one bid, a firm listed twice is one. */
export function distinctBids(bidders: readonly RadarBidder[]): RadarBidder[] {
  const seen = new Set<string>();
  return bidders.filter((bidder) => {
    const key = `${bidder.role}:${bidder.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

const SECTION_HEADING = /\b(awarded|evaluated|rejected)\s+(?:bidder|firm)/giu;

/**
 * The list a firm sits in according to the award notice's own text: the
 * section heading before its name. Parsed rows can file a consultant under
 * the wrong list (a parser that missed "Evaluated Firm(s)" put rivals into
 * the winner's joint venture), so a finding that turns on the role checks it
 * here. Null when the name is not in the text.
 */
export function textRole(award: RadarAward, name: string): RadarBidder['role'] | null {
  const text = award.notice.bodyText.replace(/\s+/g, ' ');
  const at = text.toLowerCase().indexOf(name.replace(/\s+/g, ' ').trim().toLowerCase());
  if (at < 0) {
    return null;
  }
  let role: RadarBidder['role'] | null = null;
  for (const match of text.matchAll(SECTION_HEADING)) {
    if (match.index > at) {
      break;
    }
    const heading = (match[1] ?? '').toLowerCase();
    role = heading === 'awarded' ? 'awarded' : heading === 'evaluated' ? 'evaluated' : 'rejected';
  }
  return role;
}

export interface PrintedPrice {
  readonly currency: string;
  readonly amount: number;
}

/**
 * A label, its currency code and the amount, with whatever the notice's
 * cells leave between them: the text of an award page reads "Signed Contract
 * price. UZS 3151793903.00." (a label, a full stop, the code). A label printed
 * with no amount ("Bid Price at Opening. USD . .") matches nothing.
 */
function printed(block: string, label: RegExp): PrintedPrice | null {
  const match = new RegExp(
    String.raw`${label.source}[\s.:|]*([A-Z]{3})[\s.:|]*(\d[\d,]*(?:\.\d+)?)`,
    'iu',
  ).exec(block);
  if (match?.[1] === undefined || match[2] === undefined) {
    return null;
  }
  const amount = Number(match[2].replace(/,/g, ''));
  return Number.isFinite(amount) && amount > 0
    ? { currency: match[1].toUpperCase(), amount }
    : null;
}

/**
 * The winner's evaluated and signed prices with the currency printed beside
 * each, read from the awarded block of the notice text. Stored rows keep one
 * currency per award, which turns "Evaluated USD 414,460 / Signed UZS
 * 5,330,000,000" (OP00353889) into a 12,000-fold rise; the text does not.
 */
export function printedPrices(award: RadarAward): {
  evaluated: PrintedPrice | null;
  signed: PrintedPrice | null;
} {
  const text = award.notice.bodyText.replace(/\s+/g, ' ');
  const start = text.search(/awarded\s+(?:bidder|firm)/iu);
  const rest = start < 0 ? '' : text.slice(start);
  const end = rest.search(/(?:evaluated|rejected)\s+(?:bidder|firm)/iu);
  const block = end < 0 ? rest : rest.slice(0, end);
  return {
    evaluated: printed(block, /(?:evaluated bid price|final evaluation price)/),
    signed: printed(block, /(?:signed contract price|contract price)/),
  };
}

/**
 * Two prices of one bid this far apart are a typing error upstream (OP00269829
 * prints the evaluated price a thousand times the signed one), not a fact.
 */
export const IMPLAUSIBLE_RATIO = 5;

export function plausible(left: number, right: number): boolean {
  return left > 0 && right > 0 && Math.max(left, right) / Math.min(left, right) < IMPLAUSIBLE_RATIO;
}

export function winners(award: RadarAward): RadarBidder[] {
  return award.bidders.filter((bidder) => bidder.role === 'awarded');
}

/** The awarded price the radar compares: evaluated where published, else signed. */
export function awardedPrice(award: RadarAward): { amount: number; currency: string } | null {
  const currency = award.currency;
  const amount = award.evaluatedPrice ?? award.contractPrice;
  return currency === null || amount === null || amount <= 0 ? null : { amount, currency };
}

/** US dollars of an award's signed (or evaluated) price; null without a rate. */
export function awardUsd(award: RadarAward, input: Pick<RadarInput, 'usdRate'>): number | null {
  // The text names each price's own currency; the stored row only one for all.
  const text = printedPrices(award);
  const price = text.signed ?? text.evaluated;
  const currency = price?.currency ?? award.currency;
  const amount = price?.amount ?? award.contractPrice ?? award.evaluatedPrice;
  const date = award.awardDate ?? award.notice.noticeDate;
  if (currency === null || amount === null || date === null) {
    return null;
  }
  const rate = currency.toUpperCase() === 'USD' ? 1 : input.usdRate(currency, date);
  return rate === null ? null : amount * rate;
}
