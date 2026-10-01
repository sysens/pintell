import type { Money } from '@pintell/contracts';
import { INTL_LOCALE_TAGS, type Locale } from '@pintell/i18n';

/**
 * Digit-group separators, fixed here rather than read from ICU: browsers ship
 * less Uzbek data than Node (Chrome writes "5,286" where Node writes "5 286"),
 * and a count a client component renders must read the same on both sides, or
 * hydration fails.
 */
const GROUP_SEPARATORS: Readonly<Record<Locale, string>> = { uz: ' ', ru: ' ', en: ',' };

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
    .format(value)
    .replace(/,/g, GROUP_SEPARATORS[locale]);
}

/** A count that may be fractional (6.5 person-months, 7.5 points), to at most two decimals. */
export function formatQuantity(value: number, locale: Locale): string {
  return new Intl.NumberFormat(INTL_LOCALE_TAGS[locale], { maximumFractionDigits: 2 }).format(
    value,
  );
}

/**
 * `USD 12,500,000`: the ISO code before the whole amount, as the banks publish
 * it. A code is unambiguous where a symbol is not ($ alone names several
 * currencies, and notices mix them).
 */
export function formatMoney(money: Money, locale: Locale): string {
  return `${money.currency} ${formatNumber(Math.round(money.amount), locale)}`;
}

/** 0–1 as a whole percentage in the locale's style. */
export function formatPercent(fraction: number, locale: Locale): string {
  return new Intl.NumberFormat(INTL_LOCALE_TAGS[locale], {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(fraction);
}
