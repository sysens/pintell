import { bidderRoleSchema, type RadarFact, type RadarFinding } from '@pintell/contracts';
import { INTL_LOCALE_TAGS, type Locale } from '@pintell/i18n';
import type { getTranslations } from 'next-intl/server';

import { formatCalendarDate } from '@/lib/format/dates';
import { formatMoney, formatNumber, formatPercent, formatQuantity } from '@/lib/format/numbers';

/** Facts that are a share of one (0.45 = 45%). */
const FRACTIONS = new Set(['share', 'peerShare', 'gap', 'uplift', 'over', 'elapsed']);
/** Facts that are an amount in the finding's own `currency`. */
const AMOUNTS = new Set(['price', 'signed', 'evaluated', 'estimate', 'lowestPrice', 'winnerPrice']);
/** ISR figures, in millions of US$, or of the `currency` an older report prints. */
const MILLIONS = new Set(['revised', 'original', 'cancelled']);
/** Facts an ICU `select` reads, `null` when unknown: yes/no, or a count that may be missing. */
const SWITCHES = new Set([
  'debarredOnDate',
  'debarredToday',
  'barsBankTenders',
  'sameCountry',
  'listedFromCountry',
]);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface FactLabels {
  /** A bidder role (`awarded`, `evaluated`, `rejected`) in the reader's language. */
  role: (role: string) => string;
  /** `US$ 67.7 m` (or `XDR 6.8 m`) for an amount already in millions of `currency`. */
  millions: (amount: string, currency: string) => string;
  /** What stands in for a fact the source did not give. */
  none: string;
  /** A sanction's period from its formatted dates; `until` null when it has no end. */
  period: (from: string, until: string | null) => string;
}

/** The radar block's messages and the enums, as a hook or `getTranslations` gives them. */
export type RadarMessages = Awaited<ReturnType<typeof getTranslations<'webTenders.radar'>>>;
export type EnumMessages = Awaited<ReturnType<typeof getTranslations<'enums'>>>;

/** The labels facts are written with, from the radar block's own messages: the page and the report share them. */
export function factLabels(radar: RadarMessages, enums: EnumMessages): FactLabels {
  return {
    role: (role) => {
      const parsed = bidderRoleSchema.safeParse(role);
      return parsed.success ? enums(`bidderRole.${parsed.data}`) : role;
    },
    millions: (amount, currency) => radar('millions', { amount, currency }),
    none: radar('noValue'),
    period: (from, until) =>
      until === null ? radar('periodOpen', { from }) : radar('period', { from, until }),
  };
}

/** A share of one that keeps a decimal below 10% (0.8%), whole above it. */
function percent(fraction: number, locale: Locale): string {
  if (Math.abs(fraction) >= 0.1) {
    return formatPercent(fraction, locale);
  }
  return new Intl.NumberFormat(INTL_LOCALE_TAGS[locale], {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(fraction);
}

function deadline(
  facts: Readonly<Record<string, RadarFact>>,
  side: 'text' | 'field',
  locale: Locale,
  none: string,
): string {
  const date = facts[`${side}Date`];
  const parts = [
    typeof date === 'string' ? formatCalendarDate(date, locale) : null,
    facts[`${side}Time`],
    side === 'text' ? facts.textZone : null,
  ].filter((part): part is string => typeof part === 'string' && part !== '');
  return parts.length === 0 ? none : parts.join(' ');
}

function formatFact(
  key: string,
  value: RadarFact,
  facts: Readonly<Record<string, RadarFact>>,
  locale: Locale,
  labels: FactLabels,
): string | number {
  if (value === null) {
    return SWITCHES.has(key) ? 'null' : labels.none;
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (typeof value === 'string') {
    if (value.trim() === '') {
      return labels.none;
    }
    if (key === 'role') {
      return labels.role(value);
    }
    return ISO_DATE.test(value) ? formatCalendarDate(value, locale) : value;
  }
  if (key === 'percent') {
    return percent(value / 100, locale);
  }
  if (FRACTIONS.has(key)) {
    return percent(value, locale);
  }
  if (key === 'usd') {
    return formatMoney({ amount: value, currency: 'USD' }, locale);
  }
  const currency = facts.currency;
  if (AMOUNTS.has(key)) {
    return typeof currency === 'string' && currency !== ''
      ? formatMoney({ amount: value, currency }, locale)
      : formatNumber(value, locale);
  }
  if (MILLIONS.has(key)) {
    const code = typeof currency === 'string' && currency !== '' ? currency : 'USD';
    return labels.millions(formatQuantity(value, locale), code);
  }
  // Counts stay numbers, so a message can pick a plural for them.
  return Number.isInteger(value) ? value : formatQuantity(value, locale);
}

/**
 * The values a finding's message is filled with: money with its currency,
 * shares as percentages, dates as published, roles in the reader's
 * language. Deadlines are joined into one "date time zone" value per side,
 * a sanction's dates into one period. Without a `kind` (a check's `checked`
 * facts), the values only.
 */
export function radarFactValues(
  finding: Pick<RadarFinding, 'facts'> & Partial<Pick<RadarFinding, 'kind'>>,
  locale: Locale,
  labels: FactLabels,
): Record<string, string | number> {
  const values: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(finding.facts)) {
    values[key] = formatFact(key, value, finding.facts, locale, labels);
  }
  if (
    finding.kind === 'deadline_date_differs' ||
    finding.kind === 'deadline_time_differs' ||
    finding.kind === 'deadline_time_not_stated'
  ) {
    values.text = deadline(finding.facts, 'text', locale, labels.none);
    values.field = deadline(finding.facts, 'field', locale, labels.none);
  }
  if (finding.kind === 'sanctioned_name_match') {
    const { from, until } = finding.facts;
    values.period = labels.period(
      typeof from === 'string' ? formatCalendarDate(from, locale) : labels.none,
      typeof until === 'string' ? formatCalendarDate(until, locale) : null,
    );
  }
  return values;
}
