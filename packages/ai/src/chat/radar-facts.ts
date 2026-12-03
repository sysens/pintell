import type { RadarFact } from '@pintell/contracts';

/**
 * A radar finding's facts in plain words with their units, as the tender page
 * prints them (apps/web/src/lib/tenders/radar-facts.ts keeps the same sets):
 * "revised US$ 177 m; percent 20.45%", never "revised=177". An identifier in
 * a record is an identifier in the answer, so none is passed on.
 */

/** Facts that are a share of one (0.45 = 45%). */
const FRACTIONS = new Set(['share', 'peerShare', 'gap', 'uplift', 'over', 'elapsed']);
/** Facts that are an amount in the finding's own `currency`. */
const AMOUNTS = new Set(['price', 'signed', 'evaluated', 'estimate', 'lowestPrice', 'winnerPrice']);
/** ISR figures, in millions of US$, or of the `currency` an older report prints. */
const MILLIONS = new Set(['revised', 'original', 'cancelled']);

/** `monthsLeft` → `months left`, `submission_period` → `submission period`. */
export function plainWords(identifier: string): string {
  return identifier
    .replace(/([a-z0-9])([A-Z])/gu, '$1 $2')
    .replace(/_/gu, ' ')
    .toLowerCase();
}

function decimal(value: number, digits: number): string {
  return String(Number(value.toFixed(digits)));
}

function factValue(
  key: string,
  value: RadarFact,
  facts: Readonly<Record<string, RadarFact>>,
): string {
  if (value === null) {
    return 'not given';
  }
  if (typeof value === 'boolean') {
    return value ? 'yes' : 'no';
  }
  if (typeof value === 'string') {
    return value.trim() === '' ? 'not given' : value;
  }
  const currency =
    typeof facts.currency === 'string' && facts.currency.trim() !== '' ? facts.currency : null;
  if (key === 'percent') {
    return `${decimal(value, 2)}%`;
  }
  if (FRACTIONS.has(key)) {
    return `${decimal(value * 100, 1)}%`;
  }
  if (MILLIONS.has(key)) {
    return `${currency ?? 'US$'} ${decimal(value, 2)} m`;
  }
  if (AMOUNTS.has(key) && currency !== null) {
    return `${currency} ${String(value)}`;
  }
  return String(value);
}

/** The facts as one clause, `""` when there are none. */
export function factsText(facts: Readonly<Record<string, RadarFact>>): string {
  return Object.entries(facts)
    .map(([key, value]) => `${plainWords(key)} ${factValue(key, value, facts)}`)
    .join('; ');
}
