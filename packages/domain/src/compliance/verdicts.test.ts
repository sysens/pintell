import { describe, expect, it } from 'vitest';

import { requirement } from './__fixtures__/bids.js';
import { VERDICT_CASES } from './__fixtures__/verdict-cases.js';
import { assess } from './assessment.js';

describe('the verdict evaluation set', () => {
  it.each(VERDICT_CASES)('$name', (entry) => {
    const criterion = requirement(entry.expression, {
      key: entry.key,
      appliesTo: entry.appliesTo ?? 'single',
    });
    const assessment = assess([criterion], entry.bid, {
      fx: entry.fx ?? null,
      bidder: entry.bidder ?? null,
      declarations:
        entry.declared === undefined ? undefined : new Map([[criterion.id, entry.declared]]),
    });
    const [result] = assessment.results;
    expect([result?.result.verdict, result?.standing]).toEqual([
      entry.verdict,
      entry.standing ?? 'counted',
    ]);
  });

  it('covers every shape the extraction produces from real tenders', () => {
    const names = VERDICT_CASES.map((entry) => entry.name.split(':')[0]);
    expect(new Set(names)).toEqual(
      new Set([
        'either-or',
        'currency',
        'joint venture',
        'certificate',
        'individual consultant',
        'declaration',
      ]),
    );
  });
});
