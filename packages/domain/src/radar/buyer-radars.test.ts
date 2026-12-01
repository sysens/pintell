import { describe, expect, it } from 'vitest';

import { award, bidder, input, notice } from './__fixtures__/inputs.js';
import type { RadarAward } from './inputs.js';
import {
  directSelectionShare,
  massRejectionShare,
  shortSubmissionShare,
  singleBidShare,
  supplierConcentration,
} from './buyer-radars.js';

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
