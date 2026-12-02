import { describe, expect, it } from 'vitest';

import { award, bidder, input, sanction } from './__fixtures__/inputs.js';
import { printedPrices, textRole } from './award-link.js';
import { priceAboveEvaluated } from './award-prices.js';
import { lowestBidNotAwarded } from './award-radars.js';
import { sanctionedParticipants } from './sanction-radars.js';

/** Award and debarment cases found while checking the radar against TenderRadar's ten tenders (docs/RADAR.md). */
describe('award cases from the ten-tender verification', () => {
  // OP00203275 as stored by a parser that missed "Evaluated Firm(s)": rivals inside the winner's JV.
  const misparsed = award(
    'OP00203275',
    [
      bidder('EPTISA SERVICIOS DE INGENIERIA SL', { country: 'Spain' }),
      bidder('AGRICONSULTING EUROPE .S.A', {
        country: 'Belgium',
        jvMembers: [
          'AGRICONSULTING EUROPE .S.A',
          'AL-HABSHI ENGINEERS CONSULTANTS OFFICE',
          'ROYAL DIZAYN LOYIHA',
        ],
      }),
    ],
    { awardDate: '2022-10-25' },
  );
  const text =
    'Awarded Firm(s): EPTISA SERVICIOS DE INGENIERIA SL (172318) Country: Spain Evaluated Firm(s): AGRICONSULTING EUROPE .S.A (583194) Country: Belgium AL-HABSHI ENGINEERS CONSULTANTS OFFICE (628716) Country: Kuwait ROYAL DIZAYN LOYIHA (628700) Country: Uzbekistan Final Evaluation Price USD 672750.00 Rejected Firm(s): EKOSTANDART EKSPERT (628707)';
  const withText = { ...misparsed, notice: { ...misparsed.notice, bodyText: text } };

  it('reads a firm`s list from the notice text, not from a misparsed row', () => {
    expect(textRole(withText, 'ROYAL DIZAYN LOYIHA')).toBe('evaluated');
    expect(textRole(withText, 'EPTISA SERVICIOS DE INGENIERIA SL')).toBe('awarded');
    const royal = sanction('Royal Dizayn Loyiha (TIN No. 300898378)', {
      country: 'Uzbekistan',
      from: '2019-07-22',
      until: null,
    });
    const result = sanctionedParticipants(input({ projectAwards: [withText] }, [royal]));
    expect(result).toMatchObject({
      severity: 'medium',
      findings: [{ facts: { role: 'evaluated', sameCountry: null } }],
    });
  });

  it('keeps an IDB-only sanction low: its hold on Bank tenders is not established (OP00290184)', () => {
    const bid = award(
      'OP00290184',
      [
        bidder('AFRY SWITZERLAND LTD'),
        bidder('TRACTEBEL ENGINEERING S.A', { role: 'evaluated', country: 'Belgium' }),
      ],
      { awardDate: '2024-05-07' },
    );
    const own = sanction('Tractebel Engineering S.A.', {
      sanctionedBy: 'IDB',
      country: 'Belgium',
      from: '2021-11-29',
      until: '2025-09-28',
    });
    expect(sanctionedParticipants(input({ projectAwards: [bid] }, [own]))).toMatchObject({
      severity: 'low',
      findings: [{ facts: { role: 'evaluated', debarredOnDate: true, barsBankTenders: null } }],
    });
    const crossed = sanction('Tractebel Engineering S.A.', {
      sanctionedBy: 'WBG cross debarment',
      country: 'Belgium',
      from: '2021-11-29',
      until: '2025-09-28',
    });
    expect(sanctionedParticipants(input({ projectAwards: [bid] }, [crossed]))).toMatchObject({
      severity: 'medium',
    });
  });

  it('leaves the lowest-price rule out where the notice prints rated scores', () => {
    const rated = award(
      'OPR',
      [bidder('W', { price: 120 }), bidder('L', { role: 'evaluated', price: 100 })],
      { evaluatedPrice: 120, contractPrice: 120 },
    );
    const withScores = {
      ...rated,
      notice: {
        ...rated.notice,
        bodyText: 'Awarded Bidder(s): W Evaluation Scores Technical Score: 88 Combined: 90',
      },
    };
    expect(lowestBidNotAwarded(withScores)).toMatchObject({ outcome: 'not_applicable' });
    expect(lowestBidNotAwarded(rated)).toMatchObject({ outcome: 'signal' });
  });
});

describe('prices read from the award text', () => {
  const text = (body: string) => {
    const base = award('OP00353889', [bidder('CONSTRUCTION TECHNOLOGY SERVICE')], {
      currency: 'USD',
      evaluatedPrice: 414_460.55,
      contractPrice: 5_330_000_000,
    });
    return { ...base, notice: { ...base.notice, bodyText: body } };
  };

  it('reads prices as the award page`s text prints them, a full stop after each label (OP00378324)', () => {
    const page = text(
      'Awarded Firm(s):. . . MONENCO IRAN (617656). Country: Iran. . . . Scores Technical: 89.75 . Combined: 91.80 . Rank: 1 . . . Final Evaluation Price. KGS 7201507.50. Signed Contract Price. USD 82350.00. Price: . . . Evaluated Firm(s):. . . MERCODOS ARIES INTERNATIONAL (988682).',
    );
    expect(printedPrices(page)).toEqual({
      evaluated: [{ currency: 'KGS', amount: 7_201_507.5 }],
      signed: [{ currency: 'USD', amount: 82_350 }],
    });
    const blank = text(
      'Awarded Bidder(s):. . . Q&T S.PA (396883). Bid Price at Opening. USD . . Evaluated Bid Price. USD 463958.19. . . . Signed Contract price. USD 927916.38. . .',
    );
    expect(printedPrices(blank)).toEqual({
      evaluated: [{ currency: 'USD', amount: 463_958.19 }],
      signed: [{ currency: 'USD', amount: 927_916.38 }],
    });
  });

  it('compares an evaluated price in USD with a contract signed in UZS only at a rate of the award date (OP00353889)', () => {
    const mixed = {
      ...text(
        'Awarded Bidder(s): "CONSTRUCTION TECHNOLOGY SERVICE" LLC Bid Price at Opening USD Evaluated Bid Price USD 414460.55 Signed Contract price UZS 5330000000.00 Evaluated Bidder(s): C&H',
      ),
      awardDate: '2025-02-28',
    };
    // The stored rates start in 2026: a rate 20 months later is no rate for a 5% test.
    const later = input({ usdRate: () => ({ usdPerUnit: 1 / 12_100, date: '2026-10-01' }) });
    expect(priceAboveEvaluated(mixed, later)).toMatchObject({
      outcome: 'not_checked',
      reason: 'no_fx_rate_on_date',
    });
    // At the Central Bank's rate for the award date, 12,877.37 soum, the contract is the evaluated price.
    const near = input({ usdRate: () => ({ usdPerUnit: 1 / 12_877.37, date: '2025-02-28' }) });
    expect(priceAboveEvaluated(mixed, near)).toMatchObject({
      outcome: 'clear',
      checked: {
        currency: 'USD',
        evaluated: 414_460.55,
        converted: true,
        rateDate: '2025-02-28',
        signedPrinted: 'UZS 5,330,000,000',
      },
    });
  });

  it('refuses a winner price a thousand times its contract (OP00269829 prints one)', () => {
    const typo = award(
      'OP00269829',
      [
        bidder('N COM'),
        bidder('PERFECT SERVICE SOLUTIONS', {
          role: 'evaluated',
          price: 429_640_275,
          currency: 'UZS',
        }),
      ],
      {
        currency: 'UZS',
        evaluatedPrice: 395_350_000_000,
        contractPrice: 395_350_000,
      },
    );
    expect(lowestBidNotAwarded(typo)).toMatchObject({
      outcome: 'not_checked',
      reason: 'inconsistent_prices',
    });
    expect(priceAboveEvaluated(typo, input())).toMatchObject({
      outcome: 'not_checked',
      reason: 'inconsistent_prices',
    });
  });
});
