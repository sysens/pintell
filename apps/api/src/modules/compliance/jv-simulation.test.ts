import type { TenderRulesDraft, VendorCapability } from '@pintell/contracts';
import { datedFxRates } from '@pintell/domain/compliance';
import { describe, expect, it } from 'vitest';

import type { ComplianceContext } from './compliance-context.service.js';
import { jvOutcome, simulateJv } from './jv-simulation.js';
import { NOTICE, requirement, vendor } from './testing/compliance-fakes.js';
import { visibleRequirements } from './visible-requirements.js';

const NOW = new Date('2026-10-06T09:00:00Z');

const turnover = (amount: number): VendorCapability => ({
  scalars: { annual_turnover_avg: { amount, currency: 'USD' } },
  collections: {},
  evidence: { annual_turnover_avg: ['d1'] },
});

function context(rows = [requirement()]): ComplianceContext {
  return {
    notice: NOTICE,
    visible: visibleRequirements(rows, { rfpInTor: false }),
    // The firm alone has half the turnover the tender asks for.
    vendor: vendor(turnover(500_000)),
    fx: datedFxRates({}, NOW),
    declarations: [],
    similar: new Map(),
  };
}

const rules = (overrides: Partial<TenderRulesDraft>): TenderRulesDraft => ({
  selectionMethod: null,
  submissionLanguages: [],
  jvAllowed: true,
  jvEvaluation: null,
  subconsultantExperienceCounted: null,
  oneEoiPerFirm: null,
  keyExpertsEvaluatedAtShortlist: null,
  ambiguityFlags: [],
  evidenceQuotes: ['Firms may associate in a joint venture.'],
  ...overrides,
});

describe('simulateJv', () => {
  it('reads the tender alone, combined and member by member', () => {
    const partner = { name: 'Water Consult GmbH', capability: turnover(2_000_000) };
    const scenarios = simulateJv(context(), partner, 'en', NOW);
    expect(scenarios.map((entry) => [entry.scenario, entry.minimum.satisfied])).toEqual([
      ['alone', 0],
      ['combined', 1],
      ['each_member', 0],
    ]);
    expect(scenarios[0]?.recommendation).toBe('consider_jv');
    expect(scenarios[0]?.verdicts).toEqual([
      { requirementId: requirement().id, verdict: 'failed' },
    ]);
  });

  it('keeps a rule the tender states for a criterion, whatever the scenario', () => {
    const each = requirement({ appliesTo: 'jv_each' });
    const partner = { name: 'Water Consult GmbH', capability: turnover(2_000_000) };
    const combined = simulateJv(context([each]), partner, 'en', NOW)[1];
    expect(combined?.minimum.failed).toBe(1);
  });
});

describe('jvOutcome', () => {
  it('answers with the reading the tender states, and asks when it states none', () => {
    expect(jvOutcome(rules({ jvEvaluation: 'combined' }))).toEqual({
      outcome: 'applies',
      applicable: 'combined',
    });
    expect(jvOutcome(rules({ jvEvaluation: 'lead_only' })).applicable).toBe('alone');
    expect(jvOutcome(rules({})).outcome).toBe('pending_clarification');
    const unclear = rules({
      jvEvaluation: 'each_member',
      ambiguityFlags: ['jv_application_unclear'],
    });
    expect(jvOutcome(unclear).outcome).toBe('pending_clarification');
    expect(jvOutcome(rules({ jvAllowed: false })).outcome).toBe('not_allowed');
    expect(jvOutcome(null).outcome).toBe('pending_clarification');
  });
});
