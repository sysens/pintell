import { parseAwardText } from '@pintell/domain/tenders';
import { describe, expect, it } from 'vitest';

import { awardRows } from './award-rows.js';

const now = new Date('2026-12-02T08:00:00.000Z');

/** The award template as upstream marks it up: every label and value in its own element. */
function notice(awarded: string[], evaluated: string[] = []): string {
  const cells = (lines: string[]): string => lines.map((line) => `<p>${line}</p>`).join('');
  return [
    '<p>Contract Award</p>',
    '<p>Date Notification of Award Issued</p><p>(YYYY/MM/DD)</p><p>2019/12/25</p>',
    `<p>Awarded Bidder(s):</p>${cells(awarded)}`,
    evaluated.length === 0 ? '' : `<p>Evaluated Bidder(s):</p>${cells(evaluated)}`,
  ].join('');
}

const RIVAL = [
  'YANGI AVLOD KURILISH INVEST (453177)',
  'Country: Uzbekistan',
  'Bid Price at Opening',
  'UZS 78,639,737,005.00',
  'Evaluated Bid Price',
  'UZS 77,474,070,004.43',
];

describe('award prices in several currencies (parser 7)', () => {
  it('keeps both parts of a contract signed in dollars and soum (OP00082726)', () => {
    const details = parseAwardText(
      notice(
        [
          'SINOHYDRO CORPORATION LIMITED (449102)',
          'Country: China',
          'Bid Price at Opening',
          'UZS 103,663,626,810.00',
          'Evaluated Bid Price',
          'UZS 94,239,627,770.40',
          'Signed Contract price',
          'USD 9,526,957.95; UZS 20,732,732,614.47',
        ],
        RIVAL,
      ),
    );
    expect(details.priceParts.contractPrice).toEqual([
      { currency: 'USD', amount: '9526957.95' },
      { currency: 'UZS', amount: '20732732614.47' },
    ]);
    const rows = awardRows(details, null, now);
    // Version 6 stored "UZS 9,526,957.95": the dollar part under the soum.
    expect(rows.award).toMatchObject({
      currency: 'UZS',
      evaluatedPrice: '94239627770.40',
      contractPrice: null,
      priceParts: details.priceParts,
    });
    // The winner's most final price in one currency is the evaluated one.
    expect(rows.bidders[0]).toMatchObject({
      role: 'awarded',
      price: '94239627770.40',
      currency: 'UZS',
    });
    expect(rows.bidders[0]?.priceParts?.contractPrice).toHaveLength(2);
    expect(rows.bidders[1]).toMatchObject({
      role: 'evaluated',
      price: '77474070004.43',
      currency: 'UZS',
    });
  });

  it('files a contract signed in another currency than its evaluation under its own (OP00353889)', () => {
    const rows = awardRows(
      parseAwardText(
        notice([
          '"CONSTRUCTION TECHNOLOGY SERVICE" LLC (965354)',
          'Country: Uzbekistan',
          'Bid Price at Opening',
          'USD',
          'Evaluated Bid Price',
          'USD 414460.55',
          'Signed Contract price',
          'UZS 5330000000.00',
        ]),
      ),
      null,
      now,
    );
    // Version 6 stored the winner at US$ 5,330,000,000, which the companies roster summed as dollars.
    expect(rows.bidders[0]).toMatchObject({ price: '5330000000.00', currency: 'UZS' });
    expect(rows.award).toMatchObject({
      currency: 'USD',
      evaluatedPrice: '414460.55',
      contractPrice: null,
    });
    expect(rows.award.priceParts?.contractPrice).toEqual([
      { currency: 'UZS', amount: '5330000000.00' },
    ]);
  });

  it('never takes the first of several bids printed as one contract price (OP00201449)', () => {
    const rows = awardRows(
      parseAwardText(
        notice([
          'LLC KBM (690924)',
          'Country: Kyrgyz Republic',
          'Bid Price at Opening',
          'KGS 3625800.00',
          'Evaluated Bid Price',
          'KGS 3625800.00',
          'Signed Contract price',
          'KGS 3948000.00; KGS 3625800.00',
        ]),
      ),
      null,
      now,
    );
    // KGS 3,948,000 is the rejected bidder's price; version 6 stored it as the contract.
    expect(rows.award).toMatchObject({ contractPrice: null, evaluatedPrice: '3625800.00' });
    expect(rows.bidders[0]).toMatchObject({ price: '3625800.00', currency: 'KGS' });
  });

  it('collapses a price printed three times over into one (OP00200537)', () => {
    const rows = awardRows(
      parseAwardText(
        notice([
          'AVTOLEND SERVIS (619877)',
          'Country: Uzbekistan',
          'Evaluated Bid Price',
          'UZS 384500000.00',
          'Signed Contract price',
          'UZS 384500000.00; UZS 384500000.00; UZS 384500000.00',
        ]),
      ),
      null,
      now,
    );
    expect(rows.award.contractPrice).toBe('384500000.00');
    expect(rows.bidders[0]).toMatchObject({ price: '384500000.00', currency: 'UZS' });
  });
});
