import { priceOf } from '../tenders/award-money.js';
import { looseFirmKey } from './firm-key.js';
import { currenciesOf, currencyCode, inUsd, type MoneyAmount } from './fx.js';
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

/** A bidder's name as a key: letters and digits only, lower case. */
export function bidKey(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Distinct bids: a joint venture's members are one bid, a firm listed twice is one. */
export function distinctBids(bidders: readonly RadarBidder[]): RadarBidder[] {
  const seen = new Set<string>();
  return bidders.filter((bidder) => {
    const key = `${bidder.role}:${bidKey(bidder.name)}`;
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
  const { text, lower } = flatText(award);
  const at = lower.indexOf(name.replace(/\s+/g, ' ').trim().toLowerCase());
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

/**
 * A price as the notice prints it, one part per currency (a contract priced
 * in dollars and soum has two); 'several' when one currency is printed with
 * different amounts, upstream listing every bid's price in the field.
 */
export type PrintedPrice = readonly MoneyAmount[] | 'several';

/**
 * A label and the price after it, with whatever the notice's cells leave
 * between them: the text of an award page reads "Signed Contract price. UZS
 * 3151793903.00." (a label, a full stop, the code). Further parts follow a
 * semicolon: "Signed Contract price. USD 9,526,957.95; UZS 20,732,732,614.47."
 * A label printed with no amount ("Bid Price at Opening. USD . .") matches
 * nothing.
 */
function printed(block: string, label: RegExp, day: string | null): PrintedPrice | null {
  const match = new RegExp(
    String.raw`${label.source}[\s.:|]*([A-Z]{3}[\s.:|]*\d[\d,]*(?:\.\d+)?(?:\s*[;+]\s*[A-Z]{3}\s*\d[\d,]*(?:\.\d+)?)*)`,
    'iu',
  ).exec(block);
  const parts = (match?.[1] ?? '').split(/[;+]/u).flatMap((part): MoneyAmount[] => {
    const pair = /([A-Z]{3})[\s.:|]*(\d[\d,]*(?:\.\d+)?)/iu.exec(part);
    const amount = Number((pair?.[2] ?? '').replace(/,/g, ''));
    return pair?.[1] !== undefined && Number.isFinite(amount) && amount > 0
      ? [{ currency: currencyCode(pair[1], day), amount }]
      : [];
  });
  return parts.length === 0 ? null : (priceOf(parts) ?? 'several');
}

/** An award's text and prices are read for every notice and check of the project: once per award. */
const flatTexts = new WeakMap<RadarAward, { text: string; lower: string }>();
const printedCache = new WeakMap<RadarAward, ReturnType<typeof readPrices>>();

function flatText(award: RadarAward): { text: string; lower: string } {
  let flat = flatTexts.get(award);
  if (flat === undefined) {
    const text = award.notice.bodyText.replace(/\s+/g, ' ');
    flat = { text, lower: text.toLowerCase() };
    flatTexts.set(award, flat);
  }
  return flat;
}

/**
 * The winner's evaluated and signed prices with the currency printed beside
 * each part, read from the awarded block of the notice text. Stored rows keep
 * one currency per award, which turns "Evaluated USD 414,460 / Signed UZS
 * 5,330,000,000" (OP00353889) into a 12,000-fold rise; the text does not.
 */
export function printedPrices(award: RadarAward): {
  evaluated: PrintedPrice | null;
  signed: PrintedPrice | null;
} {
  let prices = printedCache.get(award);
  if (prices === undefined) {
    prices = readPrices(award);
    printedCache.set(award, prices);
  }
  return prices;
}

function readPrices(award: RadarAward): {
  evaluated: PrintedPrice | null;
  signed: PrintedPrice | null;
} {
  const { text } = flatText(award);
  const start = text.search(/awarded\s+(?:bidder|firm)/iu);
  const rest = start < 0 ? '' : text.slice(start);
  const end = rest.search(/(?:evaluated|rejected)\s+(?:bidder|firm)/iu);
  const block = end < 0 ? rest : rest.slice(0, end);
  const day = awardDay(award);
  return {
    evaluated: printed(block, /(?:evaluated bid price|final evaluation price)/, day),
    signed: printed(block, /(?:signed contract price|contract price)/, day),
  };
}

/** The day an award's prices are converted on: its award date, else its notice's. */
export function awardDay(award: RadarAward): string | null {
  return award.awardDate ?? award.notice.noticeDate;
}

/** The price when it is one amount in one currency. */
export function onePrice(price: PrintedPrice | null): MoneyAmount | null {
  return price === null || price === 'several' || price.length !== 1 ? null : (price[0] ?? null);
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

const awardKeys = new WeakMap<RadarAward, string | null>();

/**
 * What makes two award notices one award published twice: the same winners,
 * price, currency and reference (punctuation aside: `CHSW5/NMZTOY-3(G)` and
 * `CHSW5/NMZTOY-3G`). A yearly audit by the same firm at the same fee keeps
 * its own reference (`HV-CS-1/2020_ESR`, `HV-CS-1/2021_ESRAF`). Winners are
 * compared by `looseFirmKey`, so a notice re-published with "Grup" for
 * "Group" is still the same award. Null when an award has no winner or price.
 */
export function awardKey(award: RadarAward): string | null {
  let key = awardKeys.get(award);
  if (key === undefined) {
    const firms = winners(award)
      .map((bidder) => looseFirmKey(bidder.name))
      .filter((name) => name !== '')
      .sort();
    const price = award.contractPrice ?? award.evaluatedPrice;
    key =
      firms.length === 0 || price === null
        ? null
        : [
            firms.join('+'),
            Math.round(price),
            (award.currency ?? '').toUpperCase(),
            (award.notice.bidReference ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''),
          ].join('|');
    awardKeys.set(award, key);
  }
  return key;
}

/**
 * The project's awards with each award the Bank published twice counted once,
 * the earliest notice kept (TenderRadar did the same). For counts and lists
 * over the buyer's record; a notice's own award keeps its own result.
 */
export function distinctAwards(awards: readonly RadarAward[]): RadarAward[] {
  const first = new Map<string, RadarAward>();
  const order = (award: RadarAward) => `${award.notice.noticeDate ?? '9999'}|${award.notice.id}`;
  for (const award of awards) {
    const key = awardKey(award);
    const kept = key === null ? undefined : first.get(key);
    if (key !== null && (kept === undefined || order(award) < order(kept))) {
      first.set(key, award);
    }
  }
  return awards.filter((award) => {
    const key = awardKey(award);
    return key === null || first.get(key) === award;
  });
}

/** The awarded price the radar compares: evaluated where published, else signed. */
export function awardedPrice(award: RadarAward): { amount: number; currency: string } | null {
  const currency = award.currency;
  const amount = award.evaluatedPrice ?? award.contractPrice;
  return currency === null || amount === null || amount <= 0 ? null : { amount, currency };
}

/**
 * US dollars of an award's signed (or evaluated) price, every currency part
 * converted; null without a rate. The nearest stored rate is taken whatever
 * its date: the result is compared with US$ 100k and 1m thresholds only.
 */
export function awardUsd(award: RadarAward, input: Pick<RadarInput, 'usdRate'>): number | null {
  // The text names each price's own currency; the stored row only one for all.
  const text = printedPrices(award);
  const parts = [text.signed, text.evaluated].find(
    (price): price is readonly MoneyAmount[] => price !== null && price !== 'several',
  );
  const amount = award.contractPrice ?? award.evaluatedPrice;
  const stored =
    award.currency === null || amount === null ? null : [{ currency: award.currency, amount }];
  const date = awardDay(award);
  const price = parts ?? stored;
  const usd = price === null || date === null ? null : inUsd(price, date, input, null);
  return usd === null || typeof usd === 'string' ? null : usd.usd;
}

/** Every currency an award's prices are printed or stored in, upper-cased: the rates its checks read. */
export function awardCurrencies(award: RadarAward): string[] {
  const text = printedPrices(award);
  const printedParts = [text.signed, text.evaluated].flatMap((price) =>
    price === null || price === 'several' ? [] : currenciesOf(price),
  );
  const stored = [award.currency, ...award.bidders.map((bidder) => bidder.currency)].flatMap(
    (currency) => (currency === null ? [] : [currencyCode(currency, awardDay(award))]),
  );
  return [...new Set([...printedParts, ...stored])];
}
