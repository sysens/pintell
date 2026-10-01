import type { ExpressionNode, RequirementDraft } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { containsQuote } from '../../text/quote.js';
import { requirement, solo } from '../__fixtures__/bids.js';
import { evaluateRequirement } from '../requirement.js';
import { validateRequirementDraft } from '../validate.js';
import { extractL1 } from './extract.js';

/**
 * The qualification paragraph of OP00456288 (Uzbekistan, modernisation of four
 * 220 kV substations), as the notice body holds it. Real text rather than a
 * constructed fixture: its quirks — footnote markers, doubled numerals, the
 * amount written twice — are what the rules have to survive.
 */
const REAL_NOTICE =
  '<p>The Bidders&rsquo; qualification requirements include: The qualification ' +
  'requirements for bidders, including General Experience, Specific Experience, ' +
  'Financial Capabilities, and other requirements set out in Section III of the ' +
  'RFB, shall apply.</p>' +
  '<p>Specific Experience: Participation as a contractor, joint venture ' +
  'member[1], management contractor, or subcontractor, in at least two (2) ' +
  'contracts each with a value of at least USD 22,400,000.00 (Twenty-two million ' +
  'and four hundred thousand United States Dollars) or one (1) contract with a ' +
  'value of at least USD 42,000,000.00 within the last ten (10) years ' +
  '(2016-2025), that have been successfully and substantially completed and that ' +
  'are similar to the proposed Plant and Installation Services.</p>' +
  '<p>Minimum average annual turnover of USD 28,000,000.00 (twenty-eight million ' +
  'United States Dollars), calculated as total certified payments received for ' +
  'contracts in progress and/or completed within past three years (2023-2025), ' +
  'divided by three.</p>' +
  '<p>Access to, or availability of, financial resources such as liquid assets, ' +
  'unencumbered real assets, lines of credit, and other financial means to meet: ' +
  '(i) the following cash-flow requirement: USD 5,600,000.00</p>' +
  '<p>All Bids must be accompanied by a Bid Security of USD 280,000.00 (Two ' +
  'hundred and eighty thousand United States Dollars).</p>';

function byKey(drafts: readonly RequirementDraft[]): Map<string, RequirementDraft> {
  return new Map(drafts.map((draft) => [draft.key, draft]));
}

function expressionOf(
  drafts: Map<string, RequirementDraft>,
  key: string,
): ExpressionNode | undefined {
  return drafts.get(key)?.expression;
}

const usd = (amount: number) => ({ amount, currency: 'USD' });

describe('a real notice', () => {
  const drafts = byKey(extractL1(REAL_NOTICE, { referenceYear: 2026 }));

  it('reads all four stated criteria', () => {
    expect(new Set(drafts.keys())).toEqual(
      new Set(['similar_contracts_count', 'annual_turnover_avg', 'liquid_assets', 'bid_security']),
    );
  });

  it('reads both branches of the either-or: two contracts of 22.4M, or one of 42M', () => {
    const expression = expressionOf(drafts, 'similar_contracts_count');
    const window = { field: 'completed_year', op: '>=', value: 2016 };
    expect(expression).toEqual({
      kind: 'any',
      label: 'Similar contracts',
      children: [
        {
          kind: 'count',
          entity: 'contracts',
          op: '>=',
          value: 2,
          where: [{ field: 'value', op: '>=', value: usd(22_400_000) }, window],
          label: 'Similar contracts',
        },
        {
          kind: 'count',
          entity: 'contracts',
          op: '>=',
          value: 1,
          where: [{ field: 'value', op: '>=', value: usd(42_000_000) }, window],
          label: 'Similar contracts',
        },
      ],
    });
  });

  it('satisfies the bidder who holds the one large contract', () => {
    const draft = drafts.get('similar_contracts_count');
    const large = { value: usd(45_000_000), completed_year: 2021 };
    const small = { value: usd(25_000_000), completed_year: 2020 };
    const verdict = (
      contracts: { value: { amount: number; currency: string }; completed_year: number }[],
    ) =>
      draft === undefined
        ? 'missing'
        : evaluateRequirement(requirement(draft.expression, draft), solo({}, { contracts }))
            .verdict;
    expect(verdict([large])).toBe('satisfied');
    expect(verdict([small, small])).toBe('satisfied');
    expect(verdict([small])).toBe('failed');
  });

  it('prefers the explicit year range to the arithmetic (2016, not 2026 - 10 + 1)', () => {
    const expression = expressionOf(drafts, 'similar_contracts_count');
    const years =
      expression?.kind === 'any'
        ? expression.children.flatMap((child) =>
            child.kind === 'count'
              ? (child.where ?? []).filter((filter) => filter.field === 'completed_year')
              : [],
          )
        : [];
    expect(years.map((filter) => filter.value)).toEqual([2016, 2016]);
  });

  it('reads turnover and liquid assets as money thresholds', () => {
    expect(expressionOf(drafts, 'annual_turnover_avg')).toEqual({
      kind: 'scalar',
      key: 'annual_turnover_avg',
      op: '>=',
      value: usd(28_000_000),
      label: 'Average annual turnover',
    });
    const liquid = expressionOf(drafts, 'liquid_assets');
    expect(liquid?.kind === 'scalar' && liquid.value).toEqual(usd(5_600_000));
  });

  it('marks bid security a preference, weighted low, and the rest mandatory at the default level', () => {
    expect(drafts.get('bid_security')).toMatchObject({ isMandatory: false, importance: 'low' });
    expect(drafts.get('annual_turnover_avg')).toMatchObject({
      isMandatory: true,
      importance: 'medium',
    });
  });

  it('quotes sentences that ground in the source, carrying the condition as well as the number', () => {
    for (const draft of drafts.values()) {
      expect(containsQuote(REAL_NOTICE, draft.evidenceQuote)).toBe(true);
    }
    const quote = drafts.get('annual_turnover_avg')?.evidenceQuote ?? '';
    expect(quote.toLowerCase()).toContain('average annual turnover');
    expect(quote).toContain('28,000,000');
  });

  it('produces drafts the pipeline boundary accepts unchanged', () => {
    for (const draft of drafts.values()) {
      const result = validateRequirementDraft(draft);
      expect(result.ok && result.value).toEqual(draft);
    }
  });

  it('names every criterion in three languages, never translating the quote', () => {
    expect(drafts.get('annual_turnover_avg')).toMatchObject({
      label: 'Average annual turnover',
      labelUz: 'Oʻrtacha yillik aylanma',
      labelRu: 'Среднегодовой оборот',
      appliesTo: 'single',
      confidence: 1,
    });
    expect(drafts.get('bid_security')?.labelRu).toBe('Обеспечение заявки');
  });

  it('tells a vendor short on turnover which criterion blocks them', () => {
    const bid = solo(
      { annual_turnover_avg: usd(4_000_000), liquid_assets: usd(6_000_000) },
      { contracts: [] },
    );
    const verdicts = new Map(
      [...drafts.values()].map((draft) => [
        draft.key,
        evaluateRequirement(requirement(draft.expression, draft), bid).verdict,
      ]),
    );
    expect(Object.fromEntries(verdicts)).toEqual({
      annual_turnover_avg: 'failed',
      liquid_assets: 'satisfied',
      similar_contracts_count: 'failed',
      bid_security: 'unknown',
    });
  });
});

describe('what L1 declines to say', () => {
  it('yields nothing for a notice that defers to Section III', () => {
    const text =
      '<p>The qualification requirements are set out in Section III of the bidding document, ' +
      'which may be obtained on written request.</p>';
    expect(extractL1(text)).toEqual([]);
  });

  it('does not turn a figure with no criterion into a requirement', () => {
    expect(extractL1('<p>The estimated contract value is USD 15,000,000.</p>')).toEqual([]);
  });

  it('drops a time window rather than computing it against today', () => {
    const text =
      '<p>Participation in at least two (2) contracts each of at least USD 1,000,000 within the last five (5) years.</p>';
    const [withoutYear] = extractL1(text);
    expect(
      withoutYear?.expression.kind === 'count' && withoutYear.expression.where?.map((f) => f.field),
    ).toEqual(['value']);
    const [withYear] = extractL1(text, { referenceYear: 2026 });
    expect(withYear?.expression.kind === 'count' && withYear.expression.where?.[1]).toEqual({
      field: 'completed_year',
      op: '>=',
      value: 2022,
    });
  });

  it('reads a local currency and never converts it', () => {
    const [draft] = extractL1('<p>Minimum average annual turnover of UZS 5,000,000,000.</p>');
    expect(draft?.expression.kind === 'scalar' && draft.expression.value).toEqual({
      amount: 5_000_000_000,
      currency: 'UZS',
    });
  });

  it('returns a criterion stated twice once', () => {
    const text =
      '<p>Minimum average annual turnover of USD 10,000,000.</p>' +
      '<p>Bidders must show an average annual turnover of USD 10,000,000.</p>';
    expect(extractL1(text)).toHaveLength(1);
  });

  it('ignores a reference year that cannot be a publication year', () => {
    const text = '<p>Participation in at least 2 contracts within the last 5 years.</p>';
    const [draft] = extractL1(text, { referenceYear: 26 });
    expect(draft?.expression.kind === 'count' && draft.expression.where).toBeUndefined();
  });
});

describe('a clause whose figure is in the next paragraph', () => {
  const continued =
    '<p>All Bids must be accompanied by a Bid Security in the amount of:</p><p>USD 150,000.00</p>';

  it('carries the amount across a colon, and quotes both halves', () => {
    const [draft] = extractL1(continued);
    expect(draft?.key).toBe('bid_security');
    expect(draft?.expression.kind === 'scalar' && draft.expression.value).toEqual(usd(150_000));
    expect(draft?.evidenceQuote).toContain('Bid Security');
    expect(draft?.evidenceQuote).toContain('150,000');
    expect(containsQuote(continued, draft?.evidenceQuote)).toBe(true);
  });

  it('does not reach forward without a colon, nor invent an amount', () => {
    const text =
      '<p>A Bid Security is required as specified in the bidding document.</p>' +
      '<p>The estimated contract value is USD 9,000,000.</p>';
    expect(extractL1(text)).toEqual([]);
    expect(
      extractL1('<p>All bids must be supported with a Declaration of Bid Security.</p>'),
    ).toEqual([]);
  });
});
