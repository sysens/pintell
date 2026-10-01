import type {
  CanonicalRequirementKey,
  ExpressionNode,
  Importance,
  RecordFilter,
} from '@pintell/contracts';

import { compareDecimal } from '../decimal.js';
import { parseMoney, primaryAmounts, toMoney, type FoundMoney } from './money.js';

/**
 * The deterministic rules. Each reads one sentence and returns at most one
 * criterion. Sentence scope is deliberate: it keeps the evidence quote and the
 * numbers that produced it in the same fragment, so a quote can never be
 * evidence for a threshold that came from somewhere else on the page.
 */
export interface RuleMatch {
  readonly key: CanonicalRequirementKey;
  readonly expression: ExpressionNode;
  readonly isMandatory: boolean;
  readonly importance: Importance;
}

export type Rule = (sentence: string, referenceYear: number | null) => RuleMatch | null;

/**
 * Importance as the legacy extraction prompt defines it, read off the
 * sentence's own words: `high` when the text says failing it disqualifies,
 * `low` when it softens the criterion, `medium` — the default — otherwise.
 * Rules read nothing beyond the sentence, so plain requirements stay medium.
 */
const GATE_RE =
  /\b(?:ineligible|disqualif\w*|(?:shall|will) be rejected|non-?responsive|(?:shall|will) not be (?:considered|evaluated))\b/i;
const SOFT_RE = /\b(?:desirable|preferabl[ey]|preferred|advantage(?:ous)?|an asset)\b/i;

export function importanceFromWording(sentence: string): Importance {
  if (GATE_RE.test(sentence)) {
    return 'high';
  }
  return SOFT_RE.test(sentence) ? 'low' : 'medium';
}

function largest(found: readonly FoundMoney[]): FoundMoney | undefined {
  return found.reduce<FoundMoney | undefined>(
    (best, money) =>
      best === undefined || compareDecimal(money.amount, best.amount) > 0 ? money : best,
    undefined,
  );
}

function smallest(found: readonly FoundMoney[]): FoundMoney | undefined {
  return found.reduce<FoundMoney | undefined>(
    (best, money) =>
      best === undefined || compareDecimal(money.amount, best.amount) < 0 ? money : best,
    undefined,
  );
}

const TURNOVER_RE = /annual\s+(?:\w+\s+)?turnover/i;

/** The highest figure in the stated currency: the threshold, not a per-year breakdown. */
export const turnover: Rule = (sentence) => {
  if (!TURNOVER_RE.test(sentence)) {
    return null;
  }
  const money = largest(primaryAmounts(parseMoney(sentence)));
  if (money === undefined) {
    return null;
  }
  return {
    key: 'annual_turnover_avg',
    // One threshold, stated once; whether it applies to a JV combined or to
    // each member is in the Section III matrix, which the notice does not
    // carry — `single` is the conservative reading (set by the caller).
    expression: {
      kind: 'scalar',
      key: 'annual_turnover_avg',
      op: '>=',
      value: toMoney(money),
      label: 'Average annual turnover',
    },
    isMandatory: true,
    importance: importanceFromWording(sentence),
  };
};

const LIQUID_RE = /liquid assets|cash[-\s]?flow requirement/i;

/** The lowest figure in the stated currency, as the legacy rule read it. */
export const liquidAssets: Rule = (sentence) => {
  if (!LIQUID_RE.test(sentence)) {
    return null;
  }
  const money = smallest(primaryAmounts(parseMoney(sentence)));
  if (money === undefined) {
    return null;
  }
  return {
    key: 'liquid_assets',
    expression: {
      kind: 'scalar',
      key: 'liquid_assets',
      op: '>=',
      value: toMoney(money),
      label: 'Liquid assets',
    },
    isMandatory: true,
    importance: importanceFromWording(sentence),
  };
};

const CONTRACTS_RE =
  /(?:participation|experience)\b.{0,200}?\bcontracts?\b|similar\s+(?:contracts?|nature)/is;

/**
 * "at least two (2)", "minimum of 2", "not less than two (2)". The digit in
 * brackets is preferred because the spelled-out word may be split across a
 * line; a bare count must not run on into an amount ("at least 5,000,000").
 */
const COUNT_RE =
  /(?:at least|minimum(?:\s+of)?|no(?:t)? less than|a minimum of)\s+(?:[a-z]+(?:-[a-z]+)?\s*)?\((?<paren>\d{1,3})\)|(?:at least|minimum(?:\s+of)?|no(?:t)? less than)\s+(?<plain>\d{1,3})(?![\d,.]?\d)/i;

/** "within the last ten (10) years", "past three (3) years", "last 5 years". */
const WINDOW_RE =
  /(?:last|past|preceding|previous)\s+(?:[a-z]+(?:-[a-z]+)?\s*)?\((?<paren>\d{1,2})\)\s*years|(?:last|past|preceding|previous)\s+(?<plain>\d{1,2})\s*years/i;

/**
 * A year range the notice states for itself — "(2016-2025)". Preferred over
 * arithmetic: the borrower has already done the subtraction, and its answer is
 * authoritative even when it disagrees with the stated number of years.
 * (Dashes are already folded to "-" by canonicalisation.)
 */
const YEAR_RANGE_RE = /\((?<from>(?:19|20)\d{2})\s*-\s*(?<to>(?:19|20)\d{2})\)/;

function firstNumber(pattern: RegExp, text: string): number | null {
  const groups = pattern.exec(text)?.groups;
  const digits = groups?.paren ?? groups?.plain;
  return digits === undefined ? null : Number(digits);
}

/**
 * The earliest completion year that still counts, or null. Without an
 * explicit range or the notice's own year the window is dropped rather than
 * computed against today: a 2019 notice evaluated in 2026 would silently
 * exclude every contract that actually qualified.
 */
export function yearFloor(sentence: string, referenceYear: number | null): number | null {
  const range = YEAR_RANGE_RE.exec(sentence)?.groups;
  if (range?.from !== undefined && range.to !== undefined) {
    return Math.min(Number(range.from), Number(range.to));
  }
  const window = firstNumber(WINDOW_RE, sentence);
  if (window === null || window === 0 || referenceYear === null) {
    return null;
  }
  return referenceYear - window + 1;
}

/**
 * The second branch of an either-or experience requirement — "... or one (1)
 * contract with a value of at least USD 42,000,000", "... or 3 contracts of".
 * Only an "or" followed by a count of contracts starts an alternative, so an
 * "or" inside a list of roles ("contractor, or subcontractor") does not.
 */
const ALTERNATIVE_RE =
  /\bor\s+(?:[a-z]+(?:-[a-z]+)?\s*)?\((?<paren>\d{1,3})\)\s*(?:similar\s+)?contracts?\b|\bor\s+(?<plain>\d{1,3})\s+(?:similar\s+)?contracts?\b/i;

/** One branch: a count of contracts, each worth at least `floor`, completed since `since`. */
function contractCount(
  count: number,
  floor: FoundMoney | undefined,
  since: number | null,
  label: string,
): ExpressionNode {
  const where: RecordFilter[] = [];
  if (floor !== undefined) {
    where.push({ field: 'value', op: '>=', value: toMoney(floor) });
  }
  if (since !== null) {
    where.push({ field: 'completed_year', op: '>=', value: since });
  }
  return {
    kind: 'count',
    entity: 'contracts',
    op: '>=',
    value: count,
    ...(where.length > 0 ? { where } : {}),
    label,
  };
}

/**
 * The per-contract floor of one branch: its own smallest amount in the
 * sentence's currency. Two contracts of at least X or one of at least Y states
 * Y > X, so each branch keeps its own figure rather than the sentence's smallest.
 */
function branchFloor(text: string, currency: string | undefined): FoundMoney | undefined {
  return smallest(parseMoney(text).filter((money) => money.currency === currency));
}

/**
 * A count of comparable past contracts, with its value floor and time window —
 * the criterion that motivated the expression tree (legacy D1). As a bare
 * count it would drop both, and tell a vendor with two small recent contracts
 * that they meet a threshold they miss by an order of magnitude.
 *
 * The World Bank's own sentence is often an either-or: "at least two (2)
 * contracts each of at least USD 22.4M or one (1) contract of at least USD
 * 42M within the last ten years". Reading only the first branch would fail a
 * bidder holding the one large contract, so the two branches become an `any`,
 * each with its own count and floor and both with the shared window.
 */
export const similarContracts: Rule = (sentence, referenceYear) => {
  if (!CONTRACTS_RE.test(sentence)) {
    return null;
  }
  const count = firstNumber(COUNT_RE, sentence);
  if (count === null) {
    return null;
  }
  const since = yearFloor(sentence, referenceYear);
  const currency = primaryAmounts(parseMoney(sentence))[0]?.currency;
  const alternative = ALTERNATIVE_RE.exec(sentence);
  const second = alternative?.groups?.paren ?? alternative?.groups?.plain;
  const label = 'Similar contracts';
  let expression: ExpressionNode;
  if (alternative === null || second === undefined) {
    expression = contractCount(count, branchFloor(sentence, currency), since, label);
  } else {
    const head = sentence.slice(0, alternative.index);
    const tail = sentence.slice(alternative.index);
    expression = {
      kind: 'any',
      label,
      children: [
        contractCount(count, branchFloor(head, currency), since, label),
        contractCount(Number(second), branchFloor(tail, currency), since, label),
      ],
    };
  }
  return {
    key: 'similar_contracts_count',
    expression,
    isMandatory: true,
    importance: importanceFromWording(sentence),
  };
};

const BID_SECURITY_RE = /bid security|bid[-\s]securing declaration/i;

/**
 * The bid security a bidder must post — a preference, not a gate. It is money
 * put up at submission, not a quality the bidder has, and no source says it
 * must be covered by any balance-sheet item, so it is never mandatory. It is
 * extracted anyway because it is the most frequently stated figure in the
 * corpus (20% of Invitation for Bids notices) and what a small vendor needs to
 * know before deciding to bid. The scalar key is the vendor profile's own
 * `bid_security` field (the largest security the vendor can post; legacy
 * `bid_security_capacity`), so the profile answers it as well as a
 * declaration. Undeclared, it stays unknown and counts against no one;
 * weighted `low` so it never dominates the readiness bar.
 */
export const bidSecurity: Rule = (sentence) => {
  if (!BID_SECURITY_RE.test(sentence)) {
    return null;
  }
  const money = largest(primaryAmounts(parseMoney(sentence)));
  if (money === undefined) {
    return null;
  }
  return {
    key: 'bid_security',
    expression: {
      kind: 'scalar',
      key: 'bid_security',
      op: '>=',
      value: toMoney(money),
      label: 'Bid security the bidder can post',
    },
    isMandatory: false,
    importance: 'low',
  };
};

export const RULES: readonly Rule[] = [turnover, liquidAssets, similarContracts, bidSecurity];
