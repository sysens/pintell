import {
  DECLARATION_SCALARS,
  EVIDENCE_FIELD,
  type Money,
  type NoticeSource,
  type ProfileRecord,
  type ProfileValue,
  type VendorCapability,
} from '@pintell/contracts';

import { BANK_ELIGIBILITY } from './gates/bank-members.js';
import { countryCode } from './gates/countries.js';

/**
 * What the engine reads as a member's fact: a declared value or one derived
 * from the records behind it, and whether evidence backs it.
 *
 * M3 §5: only a verified fact says "meets". A fact is verified when an
 * evidence document is attached to it (a record's `evidence_ids`, a scalar's
 * `capability.evidence[key]`); a declaration the tender itself asks for (not
 * debarred, no conflict of interest) is verified by being made.
 */
export interface ScalarFact {
  readonly value: ProfileValue;
  readonly verified: boolean;
  /** The records or scalar it was computed from, when it was not declared directly. */
  readonly derivedFrom: string | null;
}

export interface FactOptions {
  /** The tender's publication year: "the last three years" end the year before it. */
  readonly referenceYear: number | null;
  /** The publication date (`YYYY-MM-DD`), when known: whole years count to it. */
  readonly referenceDate?: string | null | undefined;
  /** The tender's bank: its membership rule answers a nationality criterion. */
  readonly bank?: NoticeSource | null | undefined;
}

export const NO_FACT_OPTIONS: FactOptions = { referenceYear: null };

function own<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/** At least one non-blank document id: an empty string proves nothing. */
function hasIds(value: ProfileValue | readonly string[] | undefined): boolean {
  return Array.isArray(value) && value.some((id) => id.trim() !== '');
}

/** A record backed by at least one evidence document. */
export function isVerifiedRecord(record: ProfileRecord): boolean {
  return hasIds(own(record, EVIDENCE_FIELD));
}

function scalarVerified(capability: VendorCapability, key: string): boolean {
  return DECLARATION_SCALARS.has(key) || hasIds(own(capability.evidence ?? {}, key));
}

function isBlank(value: ProfileValue | undefined): value is null | undefined {
  return value === null || value === undefined || (typeof value === 'string' && !value.trim());
}

const ISO_DATE_RE = /^(\d{4})-(\d{2}-\d{2})$/;

/**
 * Whole years in operation from the date of establishment to the publication
 * date: a firm founded on 31 December 2023 has two years in 2026, not three.
 * Without the publication date the year before the reference year is the
 * last one counted, so the figure never runs ahead of the firm.
 */
function yearsInOperation(capability: VendorCapability, options: FactOptions): ScalarFact | null {
  const established = own(capability.scalars, 'date_established');
  const match = typeof established === 'string' ? ISO_DATE_RE.exec(established.trim()) : null;
  const referenceYear = options.referenceYear;
  if (match?.[1] === undefined || match[2] === undefined || referenceYear === null) {
    return null;
  }
  const reference =
    options.referenceDate === null || options.referenceDate === undefined
      ? null
      : ISO_DATE_RE.exec(options.referenceDate);
  const anniversaryPassed = reference?.[2] === undefined ? false : reference[2] >= match[2];
  const years = referenceYear - Number(match[1]) - (anniversaryPassed ? 0 : 1);
  return years < 0
    ? null
    : {
        value: years,
        verified: scalarVerified(capability, 'date_established'),
        derivedFrom: 'date_established',
      };
}

function isMoney(value: ProfileValue | undefined): value is Money {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The turnover rows of the three complete years before the reference year, latest first. */
function turnoverWindow(
  capability: VendorCapability,
  referenceYear: number | null,
): (ProfileRecord | undefined)[] {
  const rows = own(capability.collections, 'turnover') ?? [];
  const byYear = new Map<number, ProfileRecord>();
  for (const row of rows) {
    const year = own(row, 'year');
    if (typeof year === 'number') {
      byYear.set(year, row);
    }
  }
  if (byYear.size === 0) {
    return [];
  }
  const latest = referenceYear === null ? Math.max(...byYear.keys()) : referenceYear - 1;
  return [latest, latest - 1, latest - 2].map((year) => byYear.get(year));
}

/**
 * Average annual turnover of the last three complete years. A year without a
 * row, or rows in different currencies, leaves it underived: averaging two
 * years as if they were three would overstate a firm that had a bad year.
 */
function averageTurnover(
  capability: VendorCapability,
  referenceYear: number | null,
): ScalarFact | null {
  const window = turnoverWindow(capability, referenceYear);
  const totals = window.map((row) => (row === undefined ? undefined : own(row, 'total')));
  if (totals.length === 0 || !totals.every(isMoney)) {
    return null;
  }
  const [first] = totals;
  if (first === undefined || totals.some((money) => money.currency !== first.currency)) {
    return null;
  }
  const sum = totals.reduce((total, money) => total + money.amount, 0);
  return {
    value: { amount: Math.round((sum / totals.length) * 100) / 100, currency: first.currency },
    verified: window.every((row) => row !== undefined && isVerifiedRecord(row)),
    derivedFrom: 'turnover',
  };
}

/**
 * Consecutive years of audited statements, counted back from the last complete
 * year: "three years of audited statements" means the three most recent, not
 * any three. A year whose `audited` is unanswered leaves the count underived
 * (open), never short.
 */
function auditedYears(capability: VendorCapability, options: FactOptions): ScalarFact | null {
  const rows = own(capability.collections, 'turnover');
  if (rows === undefined) {
    return null;
  }
  const byYear = new Map<number, ProfileRecord>();
  for (const row of rows) {
    const year = own(row, 'year');
    if (typeof year === 'number') {
      byYear.set(year, row);
    }
  }
  if (byYear.size === 0) {
    return null;
  }
  const latest =
    options.referenceYear === null ? Math.max(...byYear.keys()) : options.referenceYear - 1;
  const counted: ProfileRecord[] = [];
  for (let year = latest; ; year -= 1) {
    const row = byYear.get(year);
    const audited = row === undefined ? false : own(row, 'audited');
    if (row === undefined || audited === false) {
      break;
    }
    if (audited !== true) {
      return null;
    }
    counted.push(row);
  }
  return {
    value: counted.length,
    verified: counted.every(isVerifiedRecord),
    derivedFrom: 'turnover',
  };
}

/**
 * "Open only to firms of ADB member countries": the same membership rule the
 * eligibility gate reads, from the country the firm is incorporated in. Only
 * a "yes" is derived — a country no list places stays open, as at the gate.
 */
function nationalityEligibility(
  capability: VendorCapability,
  options: FactOptions,
): ScalarFact | null {
  const rule =
    options.bank === null || options.bank === undefined ? null : BANK_ELIGIBILITY[options.bank];
  // A firm's country of incorporation, an individual consultant's citizenship.
  const key = ['country_of_incorporation', 'nationality'].find((candidate) => {
    const value = own(capability.scalars, candidate);
    return typeof value === 'string' && value.trim() !== '';
  });
  const country = key === undefined ? undefined : own(capability.scalars, key);
  const code = typeof country === 'string' ? countryCode(country) : null;
  if (rule === null || key === undefined || code === null || rule.kind === 'unknown') {
    return null;
  }
  const eligible = rule.kind === 'open' ? !rule.held.has(code) : rule.members.has(code);
  return eligible
    ? { value: true, verified: scalarVerified(capability, key), derivedFrom: key }
    : null;
}

type Derivation = (capability: VendorCapability, options: FactOptions) => ScalarFact | null;

const DERIVATIONS: Readonly<Record<string, Derivation>> = {
  general_experience_years: yearsInOperation,
  annual_turnover_avg: (capability, options) => averageTurnover(capability, options.referenceYear),
  audited_financial_statements_years: auditedYears,
  nationality_eligibility: nationalityEligibility,
};

/**
 * A member's scalar: the declared value if there is one (a firm that typed its
 * average turnover before the yearly rows existed keeps it), else what the
 * records behind it give. Null when neither exists.
 */
export function scalarFact(
  capability: VendorCapability,
  key: string,
  options: FactOptions,
): ScalarFact | null {
  const declared = own(capability.scalars, key);
  if (!isBlank(declared)) {
    return { value: declared, verified: scalarVerified(capability, key), derivedFrom: null };
  }
  const derive = own(DERIVATIONS, key);
  return derive === undefined ? null : derive(capability, options);
}
