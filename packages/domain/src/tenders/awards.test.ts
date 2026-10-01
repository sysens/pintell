import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { cleanCurrencyName, normaliseAmount } from './award-lines.js';
import {
  AWARD_PARSER_VERSION,
  isAnonymousAwardee,
  isJointVenture,
  isUsefulAward,
  parseAwardText,
  type AwardBid,
} from './awards.js';

const names = (bids: readonly AwardBid[]): string[][] =>
  bids.map((bid) => bid.members.map((member) => member.name));

const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');

// A real upstream award body, shortened.
const BASIC = fixture('award-basic.html');
// OP00461079 cut to its section structure. Every awkward feature is upstream's:
// a joint-venture winner, the ownership disclosure between the winner and its
// rivals, and each bidder's prices printed before the next bidder's name.
const MULTI = fixture('award-multi-bidder.html');
// The second layout published under `Contract Award`, which 2,989 notices use.
const SMALL = fixture('award-small-assignment.html');

describe('the Contract Award template', () => {
  const details = parseAwardText(BASIC);

  it('extracts the winner', () => {
    expect(details.winner).toEqual({
      name: 'GLORY OFFICE SOLUTION',
      reference: '746232',
      address: '67 Motijheel BA/A (4th Floor) Dhaka-1000',
      country: 'Bangladesh',
      anonymous: false,
    });
  });

  it('extracts prices and currency as exact decimals', () => {
    expect(details).toMatchObject({
      currency: 'BDT',
      bidPriceOpening: null,
      evaluatedPrice: '15952213.00',
      contractPrice: '15952213.00',
    });
  });

  it('extracts the award date, the duration and the template', () => {
    expect(details.awardDate).toBe('2025-06-22');
    expect(details.contractDuration).toBe('30 Day(s)');
    expect(details.template).toBe('contract_award');
    expect(details.parserVersion).toBe(AWARD_PARSER_VERSION);
    expect(isUsefulAward(details)).toBe(true);
  });

  it('reads the older named-bidder layout', () => {
    const named = parseAwardText(
      '<p>Awarded Bidder(s):<br>Name: Alke Insaat Sanayi ve Ticaret A.S.<br>Address:<br>Country: Turkey<br>' +
        'Bid Price at Opening: USD 7,384,272.25<br>Evaluated Bid Price: USD 7,384,272.25</p>',
    );
    expect(named.winner?.name).toBe('Alke Insaat Sanayi ve Ticaret A.S.');
    expect(named.winner?.country).toBe('Turkey');
    expect(named.bidPriceOpening).toBe('7384272.25');
  });

  it('collects evaluated bidders', () => {
    const both = parseAwardText(
      '<p>Awarded Bidder(s):<br>Name: Winner Ltd<br>Country: Uzbekistan<br>' +
        'Evaluated Bidder(s):<br>Name: JV Runner Up Ltd<br>Country: Kazakhstan</p>',
    );
    expect(both.winner?.name).toBe('Winner Ltd');
    expect(names(both.evaluated)).toEqual([['JV Runner Up Ltd']]);
  });

  it('finds nothing useful in an empty body', () => {
    expect(isUsefulAward(parseAwardText(''))).toBe(false);
    expect(isUsefulAward(parseAwardText(null))).toBe(false);
    expect(isUsefulAward(parseAwardText('<p>Contract Award</p><p>No details published.</p>'))).toBe(
      false,
    );
  });

  it('reads a value printed on the label line', () => {
    expect(parseAwardText('<p>Duration of Contract: 12 Month(s)</p>').contractDuration).toBe(
      '12 Month(s)',
    );
  });
});

describe('bidder sections', () => {
  const details = parseAwardText(MULTI);

  it('reads a joint venture as one bid with every member', () => {
    expect(names(details.awarded)).toEqual([
      ['METAG INSAAT TICARET', '"SHAXRISABZ YASHIL DIYOR" LLC'],
    ]);
    const [bid] = details.awarded;
    expect(bid?.members[1]?.reference).toBe('1066189');
    expect(bid !== undefined && isJointVenture(bid)).toBe(true);
    expect(bid).toMatchObject({
      currency: 'USD',
      bidPriceOpening: null,
      evaluatedPrice: '9613518.63',
      contractPrice: '9613518.63',
    });
  });

  it('flattens only the lead member into the winner', () => {
    expect(details.winner?.name).toBe('METAG INSAAT TICARET');
    expect(details.winner?.country).toBe('Turkiye');
    expect(details.winner?.address).toContain('Konutkent');
    // The co-member used to be appended here, turning every JV address into a second company.
    expect(details.winner?.address).not.toContain('SHAXRISABZ');
  });

  it('does not read the beneficial ownership section as a bidder list', () => {
    const everyone = [...details.awarded, ...details.evaluated, ...details.rejected].flatMap(
      (bid) => bid.members.map((member) => member.name),
    );
    expect(everyone).not.toContain('Ahmet Munir Agca');
  });

  it('collects every evaluated company, with the price block of their bid', () => {
    expect(names(details.evaluated)).toEqual([['2-SON MKK', 'FOROUZANDEH CONSTRUCTION COMPANY']]);
    expect(details.evaluated[0]?.members[1]?.country).toBe('Iran, Islamic Republic of');
    expect(details.evaluated[0]?.evaluatedPrice).toBe('9014065.00');
  });

  it('keeps rejected bids apart with their reason', () => {
    expect(details.rejected.map((bid) => [bid.members[0]?.name, bid.rejectionReason])).toEqual([
      ['FAYZ BINOKOR OLTIARIQ LLC', 'Non Responsive'],
    ]);
    expect(details.rejected[0]?.evaluatedPrice).toBeNull();
  });

  it("gives the winner's prices to the award, not a rival's", () => {
    expect(details.currency).toBe('USD');
    expect(details.contractPrice).toBe('9613518.63');
    // A losing bidder's cheaper price must not overwrite the winner's.
    expect(details.evaluatedPrice).toBe('9613518.63');
  });

  it('keeps firms with their own price blocks as separate bids', () => {
    const split = parseAwardText(
      '<p>Awarded Bidder(s):<br>FIRST LLC (100001)<br>Country: Uzbekistan<br>' +
        'Evaluated Bid Price<br>USD 100.00<br>SECOND LLC (100002)<br>Country: Tajikistan<br>' +
        'Evaluated Bid Price<br>USD 200.00</p>',
    );
    expect(names(split.awarded)).toEqual([['FIRST LLC'], ['SECOND LLC']]);
    expect(split.awarded.map((bid) => bid.evaluatedPrice)).toEqual(['100.00', '200.00']);
    expect(split.evaluatedPrice).toBe('100.00');
  });

  it('drops a placeholder address rather than storing it', () => {
    const placeholder = parseAwardText(
      '<p>Awarded Bidder(s):<br>ARTUR OBSLEDOVANIE (1113192)<br>-<br>Country: Uzbekistan</p>',
    );
    expect(placeholder.winner?.address).toBeNull();
    expect(placeholder.winner?.country).toBe('Uzbekistan');
  });

  it('reads a rejection reason printed on the label line, and never takes the next company as one', () => {
    const rejected = parseAwardText(
      '<p>Rejected Bidder(s):<br>A LLC (100001)<br>Reason for Rejection: Late submission<br>' +
        'B LLC (100002)<br>Reason for Rejection<br>C LLC (100003)</p>',
    );
    expect(rejected.rejected.map((bid) => [bid.members[0]?.name, bid.rejectionReason])).toEqual([
      ['A LLC', 'Late submission'],
      ['B LLC', null],
      ['C LLC', null],
    ]);
  });

  it('keeps the awarded bidders of every lot', () => {
    const lots = parseAwardText(
      '<p>Lot 1</p><p>Awarded Bidder(s):<br>FIRST LLC (100001)<br>Country: Uzbekistan</p>' +
        '<p>Lot 2</p><p>Awarded Bidder(s):<br>SECOND LLC (100002)<br>Country: Tajikistan</p>',
    );
    expect(names(lots.awarded)).toEqual([['FIRST LLC'], ['SECOND LLC']]);
    expect(lots.winner?.name).toBe('FIRST LLC');
  });
});

describe('the Small Assignment template', () => {
  const details = parseAwardText(SMALL);

  it('reads the signature date as the award date', () => {
    expect(details.awardDate).toBe('2022-10-19');
    expect(details.template).toBe('small_assignment');
  });

  it('opens the winner section at the awarded-firm heading', () => {
    expect(details.winner).toMatchObject({
      name: 'HALDI CONSULT LLC',
      reference: '364477',
      country: 'Kyrgyz Republic',
    });
  });

  it('does not turn the registry id into a street address', () => {
    expect(details.winner?.address ?? '').not.toContain('23009196500120');
  });

  it('reads the stacked price block and keeps the currency name without its echo', () => {
    expect(details.contractPrice).toBe('202142.86');
    expect(details.currency).toBe('Kyrgyzstan Som');
  });

  it('keeps the duration clear of the other labels', () => {
    expect(details.contractDuration).toBe('71 Day(s)');
  });
});

describe('anonymous awardees', () => {
  const withAwardee = (awardee: string): ReturnType<typeof parseAwardText> =>
    parseAwardText(SMALL.replace('HALDI CONSULT LLC (364477)', awardee));

  it('never promotes the placeholder to a winner, but flags it', () => {
    const details = withAwardee('Individual Consultant');
    expect(details.winner).toBeNull();
    expect(details.winnerAnonymous).toBe(true);
    expect(details.awarded[0]?.members[0]?.anonymous).toBe(true);
  });

  it('still keeps the contract worth storing', () => {
    const details = withAwardee('Individual Consultant');
    expect(isUsefulAward(details)).toBe(true);
    expect(details.contractPrice).toBe('202142.86');
  });

  it('leaves a named firm unaffected', () => {
    expect(withAwardee('REAL FIRM LLC (999111)').winner?.name).toBe('REAL FIRM LLC');
    expect(isAnonymousAwardee(' Individual  ')).toBe(true);
    expect(isAnonymousAwardee('Individual Consulting Group')).toBe(false);
  });
});

describe('label collisions', () => {
  it('keeps a company whose name begins with a label word', () => {
    // PRICEWATERHOUSECOOPERS wins consulting contracts in this archive.
    const details = parseAwardText(
      SMALL.replace('HALDI CONSULT LLC (364477)', 'PRICEWATERHOUSECOOPERS (123456)'),
    );
    expect(details.winner?.name).toBe('PRICEWATERHOUSECOOPERS');
  });
});

describe('value helpers', () => {
  it('normalises amounts and refuses ambiguous ones', () => {
    expect(normaliseAmount('7,384,272.25')).toBe('7384272.25');
    expect(normaliseAmount('100.')).toBe('100');
    expect(normaliseAmount('1.234.567,89')).toBeNull();
  });

  it('drops only an exact currency echo', () => {
    expect(cleanCurrencyName('Kyrgyzstan Som (Kyrgyzstan Som)')).toBe('Kyrgyzstan Som');
    expect(cleanCurrencyName('Som (KGS)')).toBe('Som (KGS)');
  });
});
