import { describe, expect, it } from 'vitest';

import { award, bidder, input, notice } from './__fixtures__/inputs.js';
import { distinctAwards } from './award-link.js';
import { priceAboveEvaluated } from './award-prices.js';
import type { RadarAward } from './inputs.js';
import {
  directSelectionShare,
  massRejectionShare,
  shortSubmissionShare,
  singleBidShare,
  supplierConcentration,
} from './buyer-radars.js';

/** An award notice with its own date, reference, single winner and price. */
function published(
  id: string,
  noticeDate: string,
  bidReference: string,
  winner: string,
  price: number,
  overrides: Partial<RadarAward> = {},
): RadarAward {
  const base = award(id, [bidder(winner)], {
    contractPrice: price,
    evaluatedPrice: price,
    ...overrides,
  });
  return { ...base, notice: { ...base.notice, noticeDate, bidReference } };
}

/** `count` awards of one shape, numbered from `from`. */
function awards(count: number, from: number, make: (id: string) => RadarAward): RadarAward[] {
  return Array.from({ length: count }, (_, index) => make(`OP${String(from + index)}`));
}

const rejectedThree = (id: string) =>
  award(id, [
    bidder('WIN'),
    bidder('R1', { role: 'rejected' }),
    bidder('R2', { role: 'rejected' }),
    bidder('R3', { role: 'rejected' }),
  ]);
const competed = (id: string) => award(id, [bidder('WIN'), bidder('LOSE', { role: 'evaluated' })]);

describe('buyer history radars', () => {
  it('measures mass rejection against the country, not one fixed line', () => {
    // Half the buyer's awards rejected most bids; Uzbekistan's peers do so in 22%.
    const half = [...awards(5, 1, rejectedThree), ...awards(5, 10, competed)];
    expect(massRejectionShare(input({ projectAwards: half }))).toMatchObject({
      outcome: 'signal',
      severity: 'medium',
      checked: { share: 0.5, peerShare: 0.22 },
    });
    // A quarter is about the Uzbek norm: nothing to ask.
    const quarter = [...awards(3, 1, rejectedThree), ...awards(9, 10, competed)];
    expect(massRejectionShare(input({ projectAwards: quarter }))).toMatchObject({
      outcome: 'clear',
    });
    // Without a baseline the same quarter stays clear, and half is only a low signal.
    const noPeers = { singleBidShareByCountry: new Map(), massRejectionShareByCountry: new Map() };
    expect(massRejectionShare(input({ projectAwards: quarter, peers: noPeers }))).toMatchObject({
      outcome: 'clear',
    });
    expect(massRejectionShare(input({ projectAwards: half, peers: noPeers }))).toMatchObject({
      outcome: 'signal',
      severity: 'low',
    });
  });

  it('compares single bids with the country share and needs eight competitive awards', () => {
    const single = (id: string) => award(id, [bidder('ONLY')]);
    const many = [...awards(5, 1, single), ...awards(4, 10, competed)];
    expect(singleBidShare(input({ projectAwards: many }))).toMatchObject({
      outcome: 'signal',
      checked: { share: 0.56, peerShare: 0.25 },
    });
    expect(singleBidShare(input({ projectAwards: awards(7, 1, single) }))).toMatchObject({
      outcome: 'not_checked',
      reason: 'too_few_awards',
    });
    const usual = [...awards(2, 1, single), ...awards(7, 10, competed)];
    expect(singleBidShare(input({ projectAwards: usual }))).toMatchObject({ outcome: 'clear' });
  });

  it('flags direct selection above three in ten, individuals left out', () => {
    const direct = (id: string) => {
      const base = award(id, [bidder('PICKED')]);
      return { ...base, notice: { ...base.notice, methodCode: 'DIR' } };
    };
    const individual = (id: string) => {
      const base = award(id, [bidder('EXPERT')]);
      return { ...base, notice: { ...base.notice, methodCode: 'INDV' } };
    };
    const mixed = [
      ...awards(2, 1, direct),
      ...awards(3, 10, competed),
      ...awards(6, 20, individual),
    ];
    expect(directSelectionShare(input({ projectAwards: mixed }))).toMatchObject({
      outcome: 'signal',
      severity: 'medium',
      checked: { awards: 5, direct: 2 },
    });
  });

  it('names a firm holding most of the buyer`s value, and calls a mere repeat winner context', () => {
    const big = (id: string) => award(id, [bidder('ALPHA')], { contractPrice: 3_000_000 });
    const small = (id: string, winner: string) =>
      award(id, [bidder(winner)], { contractPrice: 500_000 });
    const result = supplierConcentration(
      input({
        projectAwards: [
          ...awards(3, 1, big),
          small('OP10', 'BETA'),
          small('OP11', 'BETA'),
          small('OP12', 'GAMMA'),
        ],
      }),
    );
    expect(result.findings.map((item) => [item.kind, item.facts.firm])).toEqual([
      ['supplier_concentration', 'ALPHA'],
      ['incumbent', 'BETA'],
    ]);
  });

  it('counts an award the Bank published twice once, and a yearly repeat twice', () => {
    const [first, again, audit2020, audit2021] = [
      // P120219: one award under two notices, the reference differing by brackets.
      ['OP00097860', '2012-03-01', 'CHSW5/NMZTOY-3(G)', 'art tekniks', 6_740_390, 'RUB'],
      ['OP00110826', '2012-09-14', 'CHSW5/NMZTOY-3G', 'Art Tekniks', 6_740_390, 'RUB'],
      // P116748: the same audit firm and fee two years running, each year its own contract.
      ['A2020', '2020-05-01', 'HV-CS-1/2020_ESR', 'Grant Thornton CJSC', 1_151_000, 'AMD'],
      ['A2021', '2021-05-01', 'HV-CS-1/2021_ESRAF', 'Grant Thornton CJSC', 1_151_000, 'AMD'],
    ].map(([id, date, reference, winner, price, currency]) =>
      published(String(id), String(date), String(reference), String(winner), Number(price), {
        currency: String(currency),
      }),
    ) as [RadarAward, RadarAward, RadarAward, RadarAward];
    expect(
      distinctAwards([again, first, audit2020, audit2021]).map((item) => item.notice.id),
    ).toEqual(['OP00097860', 'A2020', 'A2021']);
    const others = awards(4, 1, (id) => award(id, [bidder(`FIRM ${id}`)]));
    expect(
      directSelectionShare(input({ projectAwards: [first, again, ...others] })).checked,
    ).toMatchObject({ awards: 5 });
    // Rates for RUB and AMD, so every award is priced.
    const usdRate = (_currency: string, date: string) => ({ usdPerUnit: 0.01, date });
    const repeat = supplierConcentration(
      input({ projectAwards: [first, again, audit2020, audit2021, ...others], usdRate }),
    );
    expect(repeat.findings.map((item) => [item.facts.firm, item.facts.wins])).toEqual([
      ['Grant Thornton CJSC', 2],
    ]);
  });

  it('drops an award published twice before it folds a Turkish firm`s spellings into one', () => {
    const kalyon = [
      published('K1', '2024-03-01', 'PIU/W-01', 'Kalyon Grup İnşaat Sanayi ve Ticaret A.Ş.', 4e6),
      // The same contract published again, the winner spelt the English way.
      published('K1b', '2024-04-01', 'PIU/W-01', 'KALYON GROUP INSAAT SANAYI VE TICARET', 4e6),
      published('K2', '2024-05-01', 'PIU/W-02', 'KALYON INSAAT ANONIM SIRKETI', 4e6),
      published('K3', '2024-06-01', 'PIU/W-03', 'Kalyon Group Insaat LLC', 4e6),
    ];
    const others = awards(2, 1, (id) => award(id, [bidder(`FIRM ${id}`)], { contractPrice: 3e6 }));
    const result = supplierConcentration(input({ projectAwards: [...kalyon, ...others] }));
    expect(result.checked).toMatchObject({ awards: 5, totalUsd: 18_000_000 });
    expect(result.findings[0]).toMatchObject({
      kind: 'supplier_concentration',
      facts: { firm: 'Kalyon Grup İnşaat Sanayi ve Ticaret A.Ş.', wins: 3, share: 0.67 },
    });
  });

  it('never reads an award published twice as the same rise on another award', () => {
    const rise = { evaluatedPrice: 1_000_000 };
    const first = published('OP1', '2025-01-10', 'PIU/W-01', 'BUILDER', 1_300_000, rise);
    const again = published('OP2', '2025-02-10', 'PIU/W-01', 'BUILDER', 1_300_000, rise);
    const projectAwards = [first, again];
    expect(priceAboveEvaluated(again, input({ projectAwards }))).toMatchObject({
      severity: 'high',
      findings: [{ kind: 'price_above_evaluated' }],
    });
    // A different contract with the same rise still reads as tax.
    const other = published('OP3', '2025-03-10', 'PIU/W-02', 'BUILDER', 1_300_000, rise);
    expect(
      priceAboveEvaluated(again, input({ projectAwards: [...projectAwards, other] })).findings,
    ).toMatchObject([{ kind: 'price_above_evaluated_tax', facts: { sameUplift: 1 } }]);
  });

  it('counts short expression-of-interest periods across the buyer`s notices', () => {
    const eoi = (id: string, deadline: string) =>
      notice({ id, noticeDate: '2026-09-07', deadlineDate: deadline });
    const notices = [
      eoi('A', '2026-09-10'),
      eoi('B', '2026-09-11'),
      eoi('C', '2026-09-25'),
      eoi('D', '2026-09-28'),
      eoi('E', '2026-09-30'),
    ];
    expect(shortSubmissionShare(input({ projectNotices: notices }))).toMatchObject({
      outcome: 'signal',
      severity: 'medium',
      checked: { short: 2, checked: 5 },
    });
  });
});
