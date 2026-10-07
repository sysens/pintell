import type { JvScenarioResult, JvSimulation } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { clarificationLetter, isApplicable, orderedScenarios, verdictDifferences } from './jv';

const COUNTS = { satisfied: 0, failed: 0, unknown: 0, total: 0 };

function scenario(
  name: JvScenarioResult['scenario'],
  verdicts: JvScenarioResult['verdicts'],
): JvScenarioResult {
  return {
    scenario: name,
    gateCriteria: COUNTS,
    minimum: COUNTS,
    recommendation: 'consider_jv',
    verdicts,
  };
}

const SIMULATION: JvSimulation = {
  partnerId: 'p-1',
  partnerName: 'Fiktiv Water Consult GmbH',
  scenarios: [
    scenario('combined', [
      { requirementId: 'c3', verdict: 'satisfied' },
      { requirementId: 'c6', verdict: 'satisfied' },
    ]),
    scenario('alone', [
      { requirementId: 'c3', verdict: 'failed' },
      { requirementId: 'c6', verdict: 'satisfied' },
    ]),
  ],
  outcome: 'pending_clarification',
  applicable: null,
};

describe('JV simulation helpers', () => {
  it('orders the readings alone, combined, each member', () => {
    expect(orderedScenarios(SIMULATION).map((result) => result.scenario)).toEqual([
      'alone',
      'combined',
    ]);
  });

  it('keeps only the criteria a reading changes, comparing the readings returned', () => {
    expect(verdictDifferences(SIMULATION)).toEqual([
      {
        requirementId: 'c3',
        verdicts: { alone: 'failed', combined: 'satisfied', each_member: null },
      },
    ]);
  });

  it('names no reading while the client has to answer, and only the firm when JVs are barred', () => {
    expect(isApplicable(SIMULATION, 'alone')).toBe(false);
    expect(
      isApplicable({ ...SIMULATION, outcome: 'not_allowed', applicable: 'alone' }, 'alone'),
    ).toBe(true);
    expect(
      isApplicable({ ...SIMULATION, outcome: 'applies', applicable: 'combined' }, 'each_member'),
    ).toBe(false);
  });

  it('writes the letter with the reference line only when the tender has one', () => {
    expect(clarificationLetter({ subject: 'Subject', reference: 'Ref 1', body: 'Body' })).toBe(
      'Subject\nRef 1\n\nBody\n',
    );
    expect(clarificationLetter({ subject: 'Subject', reference: null, body: 'Body' })).toBe(
      'Subject\n\nBody\n',
    );
  });
});
