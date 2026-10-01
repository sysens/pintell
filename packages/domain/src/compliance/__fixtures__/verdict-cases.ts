import type {
  AppliesTo,
  Declaration,
  ExpressionNode,
  RequirementStanding,
  Verdict,
} from '@pintell/contracts';

import type { BidderContext } from '../applicability.js';
import type { Bid } from '../bid.js';
import { datedFxRates } from '../fx.js';
import type { FxRates } from '../money.js';
import { jointVenture, member, solo } from './bids.js';

/**
 * The verdict-level evaluation set: fixed profiles against fixed requirement
 * trees, each with the verdict a procurement officer would give. It runs in
 * the ordinary test suite, so a change to the engine that moves any of these
 * answers fails the build instead of reaching a bidder. Cases are the shapes
 * the extraction produces from real tenders: either-or experience, money in
 * another currency, joint-venture pooling, certificates typed by hand, a sole
 * expert on an individual-consultant notice, and the vendor's own answers.
 */
export interface VerdictCase {
  readonly name: string;
  readonly key: string;
  readonly expression: ExpressionNode;
  readonly appliesTo?: AppliesTo;
  readonly bid: Bid;
  readonly fx?: FxRates;
  readonly bidder?: BidderContext;
  readonly declared?: Declaration;
  readonly verdict: Verdict;
  readonly standing?: RequirementStanding;
}

const usd = (amount: number) => ({ amount, currency: 'USD' });
const contract = (value: number, year: number, currency = 'USD') => ({
  value: { amount: value, currency },
  completed_year: year,
});

/** Rates as the worker stores them, dated the day before the assessment. */
export const AS_OF = new Date('2026-09-29T08:00:00Z');
const FX = datedFxRates(
  {
    EUR: { unitsPerUsd: 0.92, date: '2026-09-28' },
    UZS: { unitsPerUsd: 12_650, date: '2026-09-28' },
    KZT: { unitsPerUsd: 480, date: '2026-08-01' },
  },
  AS_OF,
);

/** The OP00456288 criterion: two contracts of 22.4M or one of 42M, since 2016. */
const EITHER_OR: ExpressionNode = {
  kind: 'any',
  children: [
    {
      kind: 'count',
      entity: 'contracts',
      op: '>=',
      value: 2,
      where: [
        { field: 'value', op: '>=', value: usd(22_400_000) },
        { field: 'completed_year', op: '>=', value: 2016 },
      ],
    },
    {
      kind: 'count',
      entity: 'contracts',
      op: '>=',
      value: 1,
      where: [
        { field: 'value', op: '>=', value: usd(42_000_000) },
        { field: 'completed_year', op: '>=', value: 2016 },
      ],
    },
  ],
};

const TURNOVER: ExpressionNode = {
  kind: 'scalar',
  key: 'annual_turnover_avg',
  op: '>=',
  value: usd(28_000_000),
};

const ISO_9001: ExpressionNode = {
  kind: 'exists',
  entity: 'certificates',
  where: [{ field: 'name', op: '==', value: 'ISO 9001' }],
};

const soleExpert: BidderContext = { audience: 'individual', bidderKind: 'individual' };

export const VERDICT_CASES: readonly VerdictCase[] = [
  {
    name: 'either-or: the one large contract meets the second branch',
    key: 'similar_contracts_count',
    expression: EITHER_OR,
    bid: solo({}, { contracts: [contract(45_000_000, 2021)] }),
    verdict: 'satisfied',
  },
  {
    name: 'either-or: two mid-size contracts meet the first branch',
    key: 'similar_contracts_count',
    expression: EITHER_OR,
    bid: solo({}, { contracts: [contract(25_000_000, 2019), contract(23_000_000, 2022)] }),
    verdict: 'satisfied',
  },
  {
    name: 'either-or: one mid-size contract meets neither branch',
    key: 'similar_contracts_count',
    expression: EITHER_OR,
    bid: solo({}, { contracts: [contract(25_000_000, 2019), contract(60_000_000, 2012)] }),
    verdict: 'failed',
  },
  {
    name: 'either-or: a contract with no completion year could still count',
    key: 'similar_contracts_count',
    expression: EITHER_OR,
    bid: solo({}, { contracts: [{ value: usd(50_000_000) }] }),
    verdict: 'unknown',
  },
  {
    name: 'currency: soum turnover converted at the dated rate',
    key: 'annual_turnover_avg',
    expression: TURNOVER,
    bid: solo({ annual_turnover_avg: { amount: 400_000_000_000, currency: 'UZS' } }),
    fx: FX,
    verdict: 'satisfied',
  },
  {
    name: 'currency: no rate at all is unknown, never failed',
    key: 'annual_turnover_avg',
    expression: TURNOVER,
    bid: solo({ annual_turnover_avg: { amount: 400_000_000_000, currency: 'UZS' } }),
    verdict: 'unknown',
  },
  {
    name: 'currency: a stale tenge rate is unknown',
    key: 'annual_turnover_avg',
    expression: TURNOVER,
    bid: solo({ annual_turnover_avg: { amount: 20_000_000_000, currency: 'KZT' } }),
    fx: FX,
    verdict: 'unknown',
  },
  {
    name: 'joint venture: combined turnover of two partners',
    key: 'annual_turnover_avg',
    expression: TURNOVER,
    appliesTo: 'jv_combined',
    bid: jointVenture(
      member('Lead', { annual_turnover_avg: usd(18_000_000) }, {}, true),
      member('Partner', { annual_turnover_avg: { amount: 11_000_000, currency: 'EUR' } }),
    ),
    fx: FX,
    verdict: 'satisfied',
  },
  {
    name: 'joint venture: each partner must meet it alone',
    key: 'annual_turnover_avg',
    expression: TURNOVER,
    appliesTo: 'jv_each',
    bid: jointVenture(
      member('Lead', { annual_turnover_avg: usd(30_000_000) }, {}, true),
      member('Partner', { annual_turnover_avg: usd(9_000_000) }),
    ),
    verdict: 'failed',
  },
  {
    name: 'certificate: "ISO 9001:2015" meets "ISO 9001"',
    key: 'quality_certification',
    expression: ISO_9001,
    bid: solo({}, { certificates: [{ name: 'ISO 9001:2015' }] }),
    verdict: 'satisfied',
  },
  {
    name: 'certificate: only ISO 14001 held',
    key: 'quality_certification',
    expression: ISO_9001,
    bid: solo({}, { certificates: [{ name: 'ISO 14001' }] }),
    verdict: 'failed',
  },
  {
    name: 'individual consultant: a firm turnover does not apply',
    key: 'annual_turnover_avg',
    expression: TURNOVER,
    bid: solo({ general_experience_years: 15 }),
    bidder: soleExpert,
    verdict: 'unknown',
    standing: 'not_applicable',
  },
  {
    name: 'declaration: a yes settles what the profile leaves open',
    key: 'quality_certification',
    expression: ISO_9001,
    bid: solo(),
    declared: 'yes',
    verdict: 'satisfied',
  },
  {
    name: 'declaration: a yes never overrules a turnover the profile shows is short',
    key: 'annual_turnover_avg',
    expression: TURNOVER,
    bid: solo({ annual_turnover_avg: usd(20_000_000) }),
    declared: 'yes',
    verdict: 'failed',
  },
];
