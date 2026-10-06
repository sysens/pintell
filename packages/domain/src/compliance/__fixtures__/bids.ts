import type {
  ExpressionNode,
  ProfileRecord,
  ProfileValue,
  RequirementDraft,
  VendorCapability,
} from '@pintell/contracts';

import type { AssessableRequirement } from '../assessment.js';
import { bidOf, singleBid, type Bid, type BidMember } from '../bid.js';
import type { FxRates } from '../money.js';

/** Test builders. Collections left out of `collections` are undeclared, not empty. */
export function capability(
  scalars: Record<string, ProfileValue> = {},
  collections: Record<string, ProfileRecord[]> = {},
): VendorCapability {
  return { scalars, collections };
}

export function solo(
  scalars: Record<string, ProfileValue> = {},
  collections: Record<string, ProfileRecord[]> = {},
): Bid {
  return singleBid(capability(scalars, collections), 'Acme');
}

export function member(
  name: string,
  scalars: Record<string, ProfileValue> = {},
  collections: Record<string, ProfileRecord[]> = {},
  isLead = false,
): BidMember {
  return { name, capability: capability(scalars, collections), isLead };
}

export function jointVenture(...members: BidMember[]): Bid {
  return bidOf(members);
}

let serial = 0;

export function requirement(
  expression: ExpressionNode,
  fields: Partial<Omit<AssessableRequirement, 'expression'>> = {},
): AssessableRequirement {
  serial += 1;
  return {
    id: `req-${String(serial)}`,
    key: expression.kind === 'scalar' ? expression.key : 'other:test_criterion',
    expression,
    appliesTo: 'single',
    isMandatory: true,
    ...fields,
  };
}

export function draft(fields: Partial<RequirementDraft> = {}): RequirementDraft {
  return {
    key: 'annual_turnover_avg',
    label: 'Average annual turnover',
    labelUz: 'Oʻrtacha yillik aylanma',
    labelRu: 'Среднегодовой оборот',
    expression: { kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value: 1 },
    appliesTo: 'single',
    isMandatory: true,
    importance: 'medium',
    evidenceQuote: 'Minimum average annual turnover',
    confidence: 0.9,
    ...fields,
  };
}

/** Rates as a table: `{ 'EUR>USD': 1.1 }` is one euro buying 1.1 dollars. */
export function rates(table: Record<string, number>): FxRates {
  return {
    getRate: (from, to) =>
      Object.hasOwn(table, `${from}>${to}`) ? (table[`${from}>${to}`] ?? null) : null,
  };
}
