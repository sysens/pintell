import { describe, expect, it } from 'vitest';

import { award, bidder, input, notice, sanction } from './__fixtures__/inputs.js';
import { linkedAwards } from './award-link.js';
import { priceAboveEstimate, priceAboveEvaluated } from './award-prices.js';
import { directSelection, lowestBidNotAwarded, massRejection, singleBid } from './award-radars.js';
import { noticeFamilies, referenceBase, retender } from './retender.js';
import { debarmentListUrl, sanctionedParticipant } from './sanction-radars.js';

describe('award radars', () => {
  it('grades a single bid by contract size, and skips CQS where one proposal is the method', () => {
    const big = award('OP1', [bidder('HUNAN AEROSPACE')], { contractPrice: 24_235_481 });
    expect(singleBid(big, input())).toMatchObject({ outcome: 'signal', severity: 'medium' });
    const small = award('OP2', [bidder('HOWO CENTRE')], {
      currency: 'UZS',
      contractPrice: 600_000_000,
    });
    expect(singleBid(small, input())).toMatchObject({ outcome: 'signal', severity: 'info' });
    const cqs = award('OP3', [bidder('FIRM')]);
    expect(
      singleBid({ ...cqs, notice: { ...cqs.notice, methodCode: 'CQS' } }, input()),
    ).toMatchObject({ outcome: 'not_applicable' });
    const two = award('OP4', [bidder('A'), bidder('B', { role: 'evaluated' })]);
    expect(singleBid(two, input())).toMatchObject({ outcome: 'clear' });
  });

  it('flags a lower evaluated bid that lost (OP00278516: +99%)', () => {
    const result = lowestBidNotAwarded(
      award(
        'OP00278516',
        [
          bidder('SINOREACH GROUP CO. LIMITED', { price: 824_700 }),
          bidder('GENERAL SOLUTION', { role: 'evaluated', price: 413_980 }),
        ],
        {
          evaluatedPrice: 824_700,
        },
      ),
    );
    expect(result).toMatchObject({ outcome: 'signal', severity: 'medium' });
    expect(result.findings[0]?.facts).toMatchObject({ lowest: 'GENERAL SOLUTION', gap: 0.992 });
  });

  it('reads an uplift equal to a VAT rate, or repeated across the project, as tax', () => {
    const vat = award('OP5', [bidder('X')], { evaluatedPrice: 100, contractPrice: 120 });
    expect(priceAboveEvaluated(vat, input())).toMatchObject({
      severity: 'low',
      findings: [{ kind: 'price_above_evaluated_tax', confidence: 'inferred' }],
    });
    const odd = award('OP6', [bidder('X')], { evaluatedPrice: 463_958, contractPrice: 700_000 });
    expect(priceAboveEvaluated(odd, input())).toMatchObject({
      severity: 'high',
      findings: [{ kind: 'price_above_evaluated' }],
    });
    const repeated = award('OP7', [bidder('X')], { evaluatedPrice: 100, contractPrice: 117 });
    const sibling = award('OP8', [bidder('Y')], { evaluatedPrice: 200, contractPrice: 234 });
    expect(
      priceAboveEvaluated(repeated, input({ projectAwards: [repeated, sibling] })).findings[0]
        ?.kind,
    ).toBe('price_above_evaluated_tax');
  });

  it('asks a person to read a contract signed at exactly twice the evaluated price (OP00279382)', () => {
    const doubled = award('OP00279382', [bidder('Q&T S.PA')], {
      evaluatedPrice: 463_958.19,
      contractPrice: 927_916.38,
    });
    expect(priceAboveEvaluated(doubled, input())).toMatchObject({
      severity: 'info',
      findings: [
        {
          kind: 'price_above_evaluated_multiple',
          confidence: 'human_check',
          facts: { multiple: 2 },
        },
      ],
    });
  });

  it('weighs the evaluated bid against the estimate, the signed price only without one', () => {
    const doubled = award('OP00279382', [bidder('Q&T S.PA')], {
      evaluatedPrice: 463_958.19,
      contractPrice: 927_916.38,
    });
    const estimates = new Map([['OP00279382', { amount: 585_000, currency: 'USD' }]]);
    expect(priceAboveEstimate(doubled, input({ estimates }))).toMatchObject({
      outcome: 'clear',
      checked: { priceKind: 'evaluated', price: 463_958.19 },
    });
    const direct = award('OP00451053', [bidder('BUREAU VERITAS')], {
      evaluatedPrice: null,
      contractPrice: 18_714_844,
    });
    const over = priceAboveEstimate(
      direct,
      input({ estimates: new Map([['OP00451053', { amount: 15_000_000, currency: 'USD' }]]) }),
    );
    expect(over).toMatchObject({
      outcome: 'signal',
      severity: 'low',
      findings: [{ facts: { priceKind: 'signed', over: 0.248 } }],
    });
  });

  it('counts mass rejection in price methods only', () => {
    const rejected = (name: string) =>
      bidder(name, { role: 'rejected', rejectionReason: 'Non Responsive' });
    const bids = [
      bidder('W'),
      bidder('E', { role: 'evaluated' }),
      rejected('A'),
      rejected('B'),
      rejected('C'),
      rejected('D'),
      rejected('F'),
    ];
    expect(massRejection(award('OP9', bids))).toMatchObject({ outcome: 'signal', severity: 'low' });
    const qcbs = award('OP10', bids);
    expect(
      massRejection({ ...qcbs, notice: { ...qcbs.notice, methodCode: 'QCBS' } }),
    ).toMatchObject({ outcome: 'not_applicable' });
  });

  it('treats a UN agency selected directly as information', () => {
    const unicef = award('OP00468284', [bidder("UNITED NATIONS CHILDREN'S FUND (UNICEF)")], {
      contractPrice: 580_230,
    });
    const direct = { ...unicef, notice: { ...unicef.notice, methodCode: 'DIR' } };
    expect(directSelection(direct, input())).toMatchObject({
      severity: 'info',
      findings: [{ kind: 'direct_selection_un_agency' }],
    });
    const bars = { ...direct, bidders: [bidder('LLC BARS CONSULTING')] };
    expect(directSelection(bars, input())).toMatchObject({ severity: 'low' });
  });
});

describe('sanctioned participants', () => {
  const hebei = sanction('HEBEI CONSTRUCTION GROUP CORPORATION LIMITED', {
    sanctionedBy: 'ADB (cross-debarment)',
  });
  const rejected = award(
    'OP00478859',
    [
      bidder('HUNAN AEROSPACE'),
      bidder('HEBEI CONSTRUCTION GROUP CO. LTD.', { role: 'rejected', country: 'China' }),
    ],
    {
      awardDate: '2026-10-20',
    },
  );

  it('reports a rejected debarred bidder low: the buyer kept it out', () => {
    const result = sanctionedParticipant([rejected], input({}, [hebei]));
    expect(result).toMatchObject({
      outcome: 'signal',
      severity: 'low',
      findings: [{ kind: 'sanctioned_name_match', confidence: 'verified' }],
    });
    // The listing links the published list a reader can confirm it on.
    expect(result.findings[0]?.evidence[0]?.url).toContain('iadb.org');
    expect(debarmentListUrl('WBG cross debarment')).toContain('worldbank.org/');
  });

  it('reports a winner debarred on the award date high', () => {
    const won = {
      ...rejected,
      bidders: [bidder('HEBEI CONSTRUCTION GROUP CO., LTD', { country: 'China' })],
    };
    expect(sanctionedParticipant([won], input({}, [hebei]))).toMatchObject({ severity: 'high' });
  });

  it('marks a namesake from another country for a person to check', () => {
    const won = {
      ...rejected,
      bidders: [bidder('HEBEI CONSTRUCTION GROUP', { country: 'Uzbekistan' })],
    };
    expect(sanctionedParticipant([won], input({}, [hebei]))).toMatchObject({
      severity: 'medium',
      findings: [{ confidence: 'human_check' }],
    });
  });

  it('ignores a debarment that ended before the tender and before today', () => {
    const old = sanction('HEBEI CONSTRUCTION GROUP', { from: '2015-01-01', until: '2018-01-01' });
    expect(sanctionedParticipant([rejected], input({}, [old]))).toMatchObject({ outcome: 'clear' });
  });

  it('matches a list name carrying a bracketed short name or tax number', () => {
    const listed = sanction('Hebei Construction Group Corporation Limited ("Hebei Construction")', {
      aliases: ['NULL'],
    });
    expect(sanctionedParticipant([rejected], input({}, [listed]))).toMatchObject({
      findings: [{ kind: 'sanctioned_name_match' }],
    });
    const royal = sanction('Royal Dizayn Loyiha (TIN No. 300898378)', {
      country: 'Uzbekistan',
      until: null,
      from: '2019-07-22',
    });
    const evaluated = {
      ...rejected,
      bidders: [bidder('ROYAL DIZAYN LOYIHA', { role: 'evaluated' })],
    };
    expect(sanctionedParticipant([evaluated], input({}, [royal]))).toMatchObject({
      severity: 'medium',
      findings: [{ confidence: 'verified' }],
    });
  });

  it('refuses to vouch for a bidder without a current list', () => {
    expect(sanctionedParticipant([rejected], input())).toMatchObject({
      outcome: 'not_checked',
      reason: 'no_sanctions_list',
    });
  });
});

describe('re-tenders and award links', () => {
  it('keeps RFB-03 and RFQ-03 apart when the titles differ, and lots apart', () => {
    expect(referenceBase('KSP-CQS-02/2')).toBe(referenceBase('KSP/QCBS/02-2'));
    expect(referenceBase('KSP-CQS-02/2')).not.toBe(referenceBase('KSP/QCBS/02'));
    const families = noticeFamilies([
      notice({
        id: 'A',
        bidReference: 'UZ-PIU-RFB-03',
        title: 'Supply of vehicles',
        noticeDate: '2025-01-10',
        noticeType: 'Invitation for Bids',
      }),
      notice({
        id: 'B',
        bidReference: 'UZ-PIU-RFQ-03',
        title: 'Supply of office furniture',
        noticeDate: '2025-04-10',
        noticeType: 'Invitation for Bids',
      }),
      notice({
        id: 'C',
        bidReference: 'UZ-PIU-G-01',
        title: 'Laboratory equipment Lot 1',
        noticeDate: '2025-02-10',
        noticeType: 'Invitation for Bids',
      }),
      notice({
        id: 'D',
        bidReference: 'UZ-PIU-G-01',
        title: 'Laboratory equipment Lot 2',
        noticeDate: '2025-05-10',
        noticeType: 'Invitation for Bids',
      }),
    ]);
    expect(families).toEqual([]);
  });

  it('finds a re-tender that moved from QCBS to CQS (OP00477947)', () => {
    const first = notice({
      id: 'OP00421365',
      bidReference: 'KSP-QCBS-02-2',
      methodCode: 'QCBS',
      noticeDate: '2026-01-19',
      title:
        'Selection of Consultant for Construction Supervision for KSP-W-ICB-02 - "Construction of the WWTP in the city of Takhiatash and Khodjeyli" and KSP-W-NCB-05',
    });
    const again = notice({
      id: 'OP00477947',
      bidReference: 'KSP-CQS-02/2',
      methodCode: 'CQS',
      noticeDate: '2026-10-29',
      title:
        'Consulting services for construction supervision for Contracts No. KSP-W-ICB-02 and No. KSP-W-NCB-05',
    });
    const result = retender(again, noticeFamilies([first, again]));
    expect(result).toMatchObject({
      outcome: 'signal',
      severity: 'medium',
      findings: [{ kind: 'retender_method_change' }],
    });
  });

  it('links an opportunity to its later award by reference', () => {
    const eoi = notice({ bidReference: 'KG/KRED/CS/2026/CQS-01', noticeDate: '2026-09-06' });
    const later = award('OPA', [bidder('X')], {
      notice: notice({
        id: 'OPA',
        noticeType: 'Contract Award',
        bidReference: 'KG/KRED/CS/2026/CQS-01',
        noticeDate: '2026-11-01',
      }),
    });
    const unrelated = award('OPB', [bidder('Y')]);
    expect(
      linkedAwards(input({ notice: eoi, projectAwards: [later, unrelated] })).map(
        (item) => item.notice.id,
      ),
    ).toEqual(['OPA']);
  });
});
