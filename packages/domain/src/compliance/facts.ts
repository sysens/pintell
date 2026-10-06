import {
  DECLARATION_SCALARS,
  EVIDENCE_FIELD,
  type Money,
  type ProfileRecord,
  type ProfileValue,
  type VendorCapability,
} from '@pintell/contracts';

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
}

export const NO_FACT_OPTIONS: FactOptions = { referenceYear: null };

function own<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

function hasIds(value: ProfileValue | readonly string[] | undefined): boolean {
  return Array.isArray(value) && value.length > 0;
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

const ISO_DATE_RE = /^(\d{4})-\d{2}-\d{2}$/;

/** Years in operation from the date of establishment, counted to the reference year. */
function yearsInOperation(
  capability: VendorCapability,
  referenceYear: number | null,
): ScalarFact | null {
  const established = own(capability.scalars, 'date_established');
  const match = typeof established === 'string' ? ISO_DATE_RE.exec(established.trim()) : null;
  if (match?.[1] === undefined || referenceYear === null) {
    return null;
  }
  const years = referenceYear - Number(match[1]);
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

/** Years with audited statements among the turnover rows. */
function auditedYears(capability: VendorCapability): ScalarFact | null {
  const rows = own(capability.collections, 'turnover');
  if (rows === undefined) {
    return null;
  }
  const audited = rows.filter((row) => own(row, 'audited') === true);
  return {
    value: audited.length,
    verified: audited.every(isVerifiedRecord),
    derivedFrom: 'turnover',
  };
}

type Derivation = (capability: VendorCapability, referenceYear: number | null) => ScalarFact | null;

const DERIVATIONS: Readonly<Record<string, Derivation>> = {
  general_experience_years: yearsInOperation,
  annual_turnover_avg: averageTurnover,
  audited_financial_statements_years: (capability) => auditedYears(capability),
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
  return derive === undefined ? null : derive(capability, options.referenceYear);
}
