import type { TenderRulesDraft, VendorCapability } from '@pintell/contracts';
import { datedFxRates, m3Rules, singleBid } from '@pintell/domain/compliance';
import { describe, expect, it } from 'vitest';

import { evaluables, runAssessment } from './assessment-engine.js';
import { decisionFor } from './decision-view.js';
import { NOTICE, requirement } from './testing/compliance-fakes.js';
import { visibleRequirements } from './visible-requirements.js';

const NOW = new Date('2026-10-06T09:00:00Z');
const fx = datedFxRates({}, NOW);

const firm: VendorCapability = {
  scalars: {
    country_of_incorporation: 'Uzbekistan',
    annual_turnover_avg: { amount: 2_000_000, currency: 'USD' },
    working_languages: ['en'],
    not_debarred: true,
  },
  collections: {},
  evidence: { country_of_incorporation: ['d1'], annual_turnover_avg: ['d2'] },
};

const rules: TenderRulesDraft = {
  selectionMethod: 'QCBS',
  submissionLanguages: ['en'],
  jvAllowed: true,
  jvEvaluation: 'combined',
  subconsultantExperienceCounted: null,
  oneEoiPerFirm: true,
  keyExpertsEvaluatedAtShortlist: false,
  ambiguityFlags: [],
  evidenceQuotes: ['Consultants may associate in the form of a joint venture.'],
};

function card(capability: VendorCapability, notice = NOTICE, rows = [requirement()]) {
  const visible = visibleRequirements(rows, { rfpInTor: false }).rows;
  const bid = singleBid(capability);
  const run = runAssessment(
    evaluables(visible, 'en'),
    bid,
    new Map(),
    fx,
    { audience: null, bidderKind: 'firm' },
    m3Rules(notice.publishedOn, NOW),
  );
  return decisionFor(run, bid, notice, 'firm', NOW);
}

describe('decisionFor', () => {
  it('advises submitting when every gate and minimum criterion is met', () => {
    const decision = card(firm, { ...NOTICE, tenderRules: rules });
    expect(decision?.gates.map((gate) => [gate.kind, gate.verdict])).toEqual([
      ['deadline', 'satisfied'],
      ['eligibility', 'satisfied'],
      ['language', 'satisfied'],
      ['debarment', 'satisfied'],
      ['jv_rules', 'satisfied'],
    ]);
    expect(decision?.minimum).toEqual({ satisfied: 1, failed: 0, unknown: 0, total: 1 });
    expect(decision?.recommendation).toBe('submit');
    expect(decision?.tenderRules).toEqual(rules);
  });

  it('asks for the document behind a claimed figure, and the CMS account at the ADB', () => {
    const claimed = { ...firm, evidence: { country_of_incorporation: ['d1'] } };
    const decision = card(claimed, { ...NOTICE, source: 'adb' });
    expect(decision?.needsEvidence).toEqual([requirement().id]);
    expect(decision?.gates.find((gate) => gate.kind === 'registration')?.reason).toBe(
      'not_registered',
    );
    expect(decision?.recommendation).toBe('complete_profile');
  });

  it('gives no card before anything was extracted', () => {
    expect(card(firm, NOTICE, [])).toBeNull();
  });
});
