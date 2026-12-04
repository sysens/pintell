import { describe, expect, it } from 'vitest';

import { award, bidder, input, notice, sanction } from './__fixtures__/inputs.js';
import { restrictiveCriteria } from './criteria.js';
import { regulationsEdition } from './editions.js';
import { runNoticeRadars } from './run.js';
import { sanctionedParticipant } from './sanction-radars.js';

const IFB = 'Invitation for Bids';
const LONG = 'The firm shall have at least 12 years of experience in road design.';
const COUNTRY = 'The firm shall have completed assignments in the Republic of Uzbekistan.';

describe('restrictive criteria beyond the notice itself', () => {
  const reoi = (id: string, noticeDate: string, bodyText: string, methodCode = 'QCBS') =>
    notice({ id, noticeDate, bodyText, methodCode });

  it('reads the buyer`s last five firm REOIs on a bid invitation, each graded on its own', () => {
    const notices = [
      reoi('R1', '2026-01-10', `${LONG} ${COUNTRY}`),
      reoi('R2', '2026-02-10', LONG),
      reoi('R3', '2026-03-10', 'Experience in Central Asia or the CIS is required.'),
      reoi('R4', '2026-04-10', 'Core business: road design.'),
      reoi('R5', '2026-05-10', 'Core business: bridges.'),
      reoi('IC', '2026-06-10', LONG, 'INDV'),
      reoi('OLD', '2020-01-10', COUNTRY),
    ];
    const result = restrictiveCriteria(notice({ noticeType: IFB }), notices);
    expect(result.checked).toEqual({ reois: 5 });
    expect(result.findings.map((item) => [item.kind, item.facts.notice, item.severity])).toEqual([
      ['criteria_buyer_reoi', 'R1', 'medium'],
      ['criteria_buyer_reoi', 'R1', 'medium'],
      ['criteria_buyer_reoi', 'R2', 'low'],
    ]);
    expect(result.findings[0]?.evidence[0]?.noticeId).toBe('R1');
  });

  it('reads the buyer`s REOIs once for all of a project`s notices (P168233: 1,274 awards)', () => {
    let reads = 0;
    const counted = reoi('R1', '2026-01-10', LONG);
    const text = counted.bodyText;
    Object.defineProperty(counted, 'bodyText', {
      get: () => {
        reads += 1;
        return text;
      },
    });
    const notices = [
      counted,
      ...Array.from({ length: 300 }, (_, index) => notice({ id: `A${index}`, noticeType: IFB })),
    ];
    const results = notices.slice(1).map((item) => restrictiveCriteria(item, notices));
    expect(results[0]).toMatchObject({ outcome: 'signal' });
    expect(results.at(-1)).toBe(results[0]);
    expect(reads).toBeLessThanOrEqual(2);
  });

  it('says so when the buyer published no REOI to read', () => {
    expect(restrictiveCriteria(notice({ noticeType: IFB }), [])).toMatchObject({
      outcome: 'not_applicable',
      reason: 'no_reoi',
    });
  });
});

describe('edition of the Regulations', () => {
  const citing = (noticeDate: string) =>
    notice({
      noticeDate,
      bodyText:
        'The consultant will be selected in accordance with the World Bank Procurement Regulations for IPF Borrowers, November 2020. Expressions of interest must be delivered by October 30, 2026.',
    });

  it('notes an edition before the 7th cited after September 2025, as context', () => {
    expect(regulationsEdition(input({ notice: citing('2026-10-01') })).findings).toMatchObject([
      { kind: 'regulations_superseded_edition', severity: 'info', facts: { cited: 4 } },
    ]);
    expect(regulationsEdition(input({ notice: citing('2025-03-01') }))).toMatchObject({
      outcome: 'clear',
    });
  });

  it('puts the cited edition on every rule-based result of the notice', () => {
    const results = runNoticeRadars(input({ notice: citing('2026-10-01') }));
    const rule = results.filter((result) => result.basis === 'rule');
    expect(rule.length).toBeGreaterThan(0);
    expect(rule.every((result) => result.checked.citedEdition === 4)).toBe(true);
    expect(
      results.some((result) => 'citedEdition' in result.checked && result.basis !== 'rule'),
    ).toBe(false);
  });
});

describe('debarred firms of the notice`s country', () => {
  it('counts them as context on the sanctions result', () => {
    const list = [
      sanction('ALPHA LLC', { country: 'Uzbekistan' }),
      sanction('BETA LLC', { country: 'China', nationality: 'Uzbekistan' }),
      sanction('GAMMA LLC'),
    ];
    const awards = [award('OP9', [bidder('DELTA LLC')])];
    expect(sanctionedParticipant(awards, input({}, list))).toMatchObject({
      outcome: 'clear',
      checked: { listedFromCountry: 2 },
    });
  });
});
