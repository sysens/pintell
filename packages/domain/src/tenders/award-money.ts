import type { MoneyPart } from '@pintell/contracts';

/**
 * Prices printed in several currencies. A contract can be priced partly in
 * US dollars and partly in the borrower's currency, and the notice prints
 * every part in one cell: "USD 9,526,957.95; UZS 20,732,732,614.47"
 * (OP00082726). 139 of 17,207 World Bank award notices print a price this
 * way, 54 of them the winner's signed contract (December 2026).
 */

/** A code, then the amount: `USD 9,526,957.95`. */
const PAIR = /([A-Z]{3})\s*(\d[\d,]*(?:\.\d+)?)/y;
const STORABLE = /^\d{1,16}(?:\.\d+)?$/;
/** What may stand between two parts of one price. */
const BETWEEN = /(?:\s*(?:[;+&,]|\band\b)\s*|\s+)/y;

/**
 * An upstream amount as an exact decimal string ("7,384,272.25" -> "7384272.25")
 * for a `numeric` column, or null when the digits do not form one number (a
 * European "1.234.567,89" is refused rather than misread).
 */
export function normaliseAmount(raw: string): string | null {
  const plain = raw.replace(/,/g, '').replace(/\.+$/, '');
  return /^\d+(?:\.\d+)?$/.test(plain) ? plain : null;
}

/**
 * The parts at the start of `text` (after any spaces, colons or full stops):
 * each currency code with its amount, while they follow one another. Reading
 * stops at the first thing that is not another part, so a label or a name
 * after the price is never taken for one.
 */
export function moneyParts(text: string): MoneyPart[] {
  const parts: MoneyPart[] = [];
  const start = /^[\s.:|]*/.exec(text)?.[0].length ?? 0;
  let at = start;
  for (;;) {
    PAIR.lastIndex = at;
    const match = PAIR.exec(text);
    const amount = normaliseAmount(match?.[2] ?? '');
    // numeric(18, 2) holds sixteen integer digits; a longer figure is a parse artefact.
    if (match === null || amount === null || !STORABLE.test(amount)) {
      return parts;
    }
    parts.push({ currency: match[1] ?? '', amount });
    BETWEEN.lastIndex = PAIR.lastIndex;
    const gap = BETWEEN.exec(text);
    if (gap === null) {
      return parts;
    }
    at = BETWEEN.lastIndex;
  }
}

/**
 * The parts as one price: identical parts collapse into one, one part per
 * currency stays. One currency printed with different amounts is not a price
 * but upstream listing several bids in the field ("KGS 3948000.00; KGS
 * 3625800.00", OP00201449: the first is a rejected bid) — null, never the
 * first or the sum.
 */
export function priceOf<T extends { readonly currency: string; readonly amount: string | number }>(
  parts: readonly T[],
): T[] | null {
  const byCurrency = new Map<string, T>();
  for (const part of parts) {
    const key = part.currency.trim().toUpperCase();
    const known = byCurrency.get(key);
    if (known === undefined) {
      byCurrency.set(key, part);
    } else if (Number(known.amount) !== Number(part.amount)) {
      return null;
    }
  }
  return [...byCurrency.values()];
}

/** The price when it is in one currency; null when empty, in several currencies or ambiguous. */
export function singlePart<
  T extends { readonly currency: string; readonly amount: string | number },
>(parts: readonly T[]): T | null {
  const price = priceOf(parts);
  return price?.length === 1 ? (price[0] ?? null) : null;
}
