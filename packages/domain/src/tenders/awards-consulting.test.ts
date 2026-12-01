import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { parseAwardText, type AwardBid } from './awards.js';

const names = (bids: readonly AwardBid[]): string[][] =>
  bids.map((bid) => bid.members.map((member) => member.name));

// OP00203275 as upstream publishes it: a Fixed Budget Selection award, whose
// lists are headed `Evaluated Firm(s)` and `Rejected Firm(s)` and whose
// prices are `Final Evaluation Price`.
const CONSULTING = readFileSync(
  new URL('./__fixtures__/award-consulting-firms.html', import.meta.url),
  'utf8',
);

describe('a consulting award with firm lists', () => {
  const award = parseAwardText(CONSULTING);

  it('keeps the evaluated and rejected firms out of the winner', () => {
    expect(names(award.awarded)).toEqual([
      ['EPTISA SERVICIOS DE INGENIERIA SL', 'EPTISA MHENDISLIK LTD.'],
    ]);
    expect(names(award.evaluated)).toEqual([
      ['AGRICONSULTING EUROPE .S.A', 'ARPA CONSULTING LLC', 'INFRATECH CONSULTING SDN'],
      ['AL-HABSHI ENGINEERS CONSULTANTS OFFICE', 'ROYAL DIZAYN LOYIHA'],
    ]);
    expect(names(award.rejected)[0]?.[0]).toBe('EKOSTANDART EKSPERT');
    expect(award.rejected[0]?.rejectionReason).toBe('Failure to meet minimum technical score');
  });

  it('reads the final evaluation prices', () => {
    expect(award.evaluatedPrice).toBe('672875.00');
    expect(award.contractPrice).toBe('675875.00');
    expect(award.evaluated.map((bid) => bid.evaluatedPrice)).toEqual(['672940.00', '672750.00']);
  });
});
