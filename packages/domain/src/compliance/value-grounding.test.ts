import type { ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { quotedNumbers } from './quote-numbers.js';
import { ungroundedNumbers } from './value-grounding.js';

const usd = (amount: number) => ({ amount, currency: 'USD' });
const turnover = (amount: number): ExpressionNode => ({
  kind: 'scalar',
  key: 'annual_turnover_avg',
  op: '>=',
  value: usd(amount),
});

describe('quotedNumbers', () => {
  it('reads one figure in every spelling procurement text uses', () => {
    for (const quote of [
      'USD 28,000,000.00',
      'USD 28 000 000',
      'USD 28.000.000',
      '28 million US dollars',
      'USD 28M',
      'twenty-eight million United States Dollars',
    ]) {
      expect(quotedNumbers(quote).has('28000000'), quote).toBe(true);
    }
  });

  it('reads decimals with a scale, and spelled-out compounds', () => {
    expect(quotedNumbers('USD 5.6 mln').has('5600000')).toBe(true);
    expect(quotedNumbers('EUR 1,2 million').has('1200000')).toBe(true);
    expect(
      quotedNumbers('Twenty-two million and four hundred thousand United States Dollars').has(
        '22400000',
      ),
    ).toBe(true);
  });

  it('reads a count written twice, and both years of a range', () => {
    const numbers = quotedNumbers('at least two (2) contracts within (2016-2025)');
    expect(['2', '2016', '2025'].every((key) => numbers.has(key))).toBe(true);
  });

  it('reads French, Russian and Spanish scale words, plural, after a spelled-out copy', () => {
    // EBRD-47137876 (Tunisia), Section IV in French, read 2026-12-04.
    const cases: readonly (readonly [string, string])[] = [
      ["au moins 32 (trente deux) millions d'euros", '32000000'],
      ["équivalentes à 13 (treize) millions d'euros", '13000000'],
      ['un chiffre de 1,5 milliard de francs CFA', '1500000000'],
      ['не менее 2,5 млн долларов США', '2500000'],
      ['не менее 5 миллионов долларов', '5000000'],
      ['не менее 300 тыс. долларов', '300000'],
      ['un mínimo de 10 millones de dólares', '10000000'],
      ['USD 28 (twenty-eight) million', '28000000'],
      ['two million and 3 millions', '3000000'],
    ];
    for (const [quote, key] of cases) {
      expect(quotedNumbers(quote).has(key), quote).toBe(true);
    }
  });

  it('reads French and Russian number words, Russian counts in the genitive', () => {
    const cases: readonly (readonly [string, string])[] = [
      ['plusieurs centrales solaires photovoltaïques (au moins deux)', '2'],
      ["trente deux millions d'euros", '32000000'],
      ['dix-huit mois', '18'],
      ['quatre-vingt-dix jours', '90'],
      ['quatre-vingts jours', '80'],
      ['deux cents mètres', '200'],
      ['cent jours', '100'],
      ['vingt et un jours', '21'],
      ['не менее двух контрактов', '2'],
      ['не менее трёх лет', '3'],
      ['пять миллионов долларов', '5000000'],
      ['двадцать пять', '25'],
    ];
    for (const [quote, key] of cases) {
      expect(quotedNumbers(quote).has(key), quote).toBe(true);
    }
  });

  it('never reads a scale into a word that only starts like one, or into words between', () => {
    expect(quotedNumbers('a 5 metres wide road').has('5000000')).toBe(false);
    expect(quotedNumbers('2 (two) contracts and 3 months').has('2000000')).toBe(false);
    expect(quotedNumbers('2 (two) contracts and 3 months').has('2')).toBe(true);
  });
});

describe('ungroundedNumbers', () => {
  const quote = 'Minimum average annual turnover of USD 28,000,000.00 (twenty-eight million)';

  it('accepts a tree whose numbers its quote states', () => {
    expect(ungroundedNumbers(turnover(28_000_000), quote)).toEqual([]);
  });

  it("grounds EBRD-47137876's solar plant row: two plants, completed since 2021", () => {
    const plants: ExpressionNode = {
      kind: 'count',
      entity: 'contracts',
      op: '>=',
      value: 2,
      where: [
        { field: 'subsectors', op: '==', value: ['solar'] },
        { field: 'completed_year', op: '>=', value: 2021 },
      ],
    };
    const quoted =
      "Expérience d'achèvement significatif : La réalisation complète de plusieurs centrales solaires photovoltaïques (au moins deux) en exploitation, durant les 5 dernières années (2021-2025)";
    expect(ungroundedNumbers(plants, quoted)).toEqual([]);
  });

  it('grounds a degree level by the degree the quote names, not by a digit', () => {
    const degree = (value: number): ExpressionNode => ({
      kind: 'scalar',
      key: 'academic_degree_level',
      op: '>=',
      value,
    });
    expect(
      ungroundedNumbers(degree(1), "(a) Bachelor's degree, or equivalent, in Accounting."),
    ).toEqual([]);
    expect(
      ungroundedNumbers(degree(1), "A college degree (bachelor's degree or higher) in IT"),
    ).toEqual([]);
    expect(
      ungroundedNumbers(degree(2), 'an advanced university degree in transport, economics'),
    ).toEqual([]);
    expect(ungroundedNumbers(degree(3), 'a PhD in economics')).toEqual([]);
    expect(ungroundedNumbers(degree(2), "a bachelor's degree in engineering")).toEqual([2]);
  });

  it('names a threshold the quote does not state', () => {
    expect(ungroundedNumbers(turnover(38_000_000), quote)).toEqual([38_000_000]);
  });

  it('checks counts and filters too, and forgives a count of one', () => {
    const tree: ExpressionNode = {
      kind: 'any',
      children: [
        { kind: 'count', entity: 'contracts', op: '>=', value: 3 },
        {
          kind: 'count',
          entity: 'contracts',
          op: '>=',
          value: 1,
          where: [{ field: 'value', op: '>=', value: usd(42_000_000) }],
        },
      ],
    };
    const stated = 'two (2) contracts, or a contract of at least USD 42,000,000';
    expect(ungroundedNumbers(tree, stated)).toEqual([3]);
  });

  it('accepts a year floor computed from "the last N years" and the publication year', () => {
    const tree: ExpressionNode = {
      kind: 'count',
      entity: 'contracts',
      op: '>=',
      value: 2,
      where: [{ field: 'completed_year', op: '>=', value: 2017 }],
    };
    const stated = 'two (2) similar contracts within the last ten (10) years';
    expect(ungroundedNumbers(tree, stated, 2026)).toEqual([]);
    expect(ungroundedNumbers(tree, stated, null)).toEqual([2017]);
    expect(ungroundedNumbers(tree, stated, 2030)).toEqual([2017]);
  });

  describe('with the period line of the quote’s table (EBRD Section IV, 2026-12-03)', () => {
    const PERIOD = 'Period: from 01/2021 to deadline for submission of proposals';
    const ROW = 'A Participant shall demonstrate experience in a minimum of two (2) contracts.';
    const contracts = (year: number, amount?: number): ExpressionNode => ({
      kind: 'count',
      entity: 'contracts',
      op: '>=',
      value: 2,
      where: [
        { field: 'completed_year', op: '>=', value: year },
        ...(amount === undefined
          ? []
          : [{ field: 'value', op: '>=' as const, value: usd(amount) }]),
      ],
    });

    it('grounds a record year the period states, and no other', () => {
      expect(ungroundedNumbers(contracts(2021), ROW)).toEqual([2021]);
      expect(ungroundedNumbers(contracts(2021), ROW, null, PERIOD)).toEqual([]);
      expect(ungroundedNumbers(contracts(2020), ROW, null, PERIOD)).toEqual([2020]);
    });

    it('grounds nothing but years: an amount still needs the quote', () => {
      const period = 'Period: from 01/2021 to 12/2025, contracts of USD 2,000,000';
      expect(ungroundedNumbers(contracts(2021, 2_000_000), ROW, null, period)).toEqual([2_000_000]);
    });

    it('grounds a number of years its range spans', () => {
      const audited: ExpressionNode = {
        kind: 'scalar',
        key: 'audited_financial_statements_years',
        op: '>=',
        value: 3,
        unit: 'years',
      };
      const soundness = 'Financial soundness shall be demonstrated by audited statements.';
      expect(ungroundedNumbers(audited, soundness)).toEqual([3]);
      expect(
        ungroundedNumbers(audited, soundness, null, 'Period: from 01/2023 to 12/2025'),
      ).toEqual([]);
      expect(ungroundedNumbers(audited, soundness, null, PERIOD)).toEqual([3]);
    });
  });
});
