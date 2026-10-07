import type { ExpressionNode } from '@pintell/contracts';
import { fxFromQuotes } from '@pintell/domain/matching';
import { describe, expect, it } from 'vitest';

import {
  AnswerCacheStore,
  type CacheSweep,
  ExpireAnswerCacheHandler,
} from './expire-answer-cache.handler.js';
import {
  MATCH_SCORER_VERSION,
  type NoticeFacts,
  type OrganizationFacts,
  scoreNotice,
  type StoredRequirement,
} from './score-notice.js';

const now = new Date('2026-09-24T08:00:00.000Z');
// EUR quoted the fx_rates way: units per USD.
const fx = fxFromQuotes('USD', { EUR: 0.9259259259 });

const turnover: ExpressionNode = {
  kind: 'scalar',
  key: 'annual_turnover_avg',
  op: '>=',
  value: { amount: 1_000_000, currency: 'USD' },
};

function requirement(overrides: Partial<StoredRequirement> = {}): StoredRequirement {
  return {
    id: 'req-1',
    noticeId: 'OP1',
    key: 'annual_turnover_avg',
    criterionId: 'crit-turnover',
    label: 'Average annual turnover',
    expression: turnover,
    appliesTo: 'single',
    isMandatory: true,
    importance: 'high',
    ambiguityFlags: [],
    layer: 'L2',
    grounding: 'verified',
    reviewStatus: 'not_required',
    evidenceQuote: 'Minimum average annual turnover of USD 1,000,000',
    sourceKind: null,
    runCreatedAt: new Date('2026-09-20T00:00:00.000Z'),
    ...overrides,
  };
}

const notice: NoticeFacts = {
  id: 'OP1',
  category: 'consulting',
  subcategory: 'engineering',
  audience: 'firm',
  countries: ['Uzbekistan'],
  estimatedValue: '500000.00',
  currency: 'USD',
  publishedOn: '2026-09-01',
  source: 'adb',
};

function organization(overrides: Partial<OrganizationFacts> = {}): OrganizationFacts {
  return {
    kind: 'firm',
    capability: {
      scalars: { annual_turnover_avg: { amount: 1_500_000, currency: 'EUR' } },
      collections: {},
      evidence: { annual_turnover_avg: ['doc-statements'] },
    },
    sectors: ['consulting'],
    countries: ['Uzbekistan'],
    declarations: new Map(),
    ...overrides,
  };
}

describe('scoreNotice', () => {
  it('assesses the requirements through the FX table and caches the readiness', () => {
    const scores = scoreNotice(organization(), notice, [requirement()], fx, now);
    // 1.5 M EUR is 1.62 M USD at 0.9259 EUR per USD: the threshold is met.
    expect(scores.compliance).toMatchObject({
      status: 'eligible',
      score: 1,
      requirements: 1,
      satisfied: 1,
      blocked: false,
      computedAt: now,
    });
    expect(scores.match.scorerVersion).toBe(MATCH_SCORER_VERSION);
    expect(scores.match.hardEligibilityPass).toBe(true);
    expect(Object.keys(scores.match.breakdown).sort()).toEqual([
      'experience',
      'financial',
      'geography',
      'sector',
    ]);
    expect(JSON.parse(scores.match.explanation ?? '[]')).toBeInstanceOf(Array);
  });

  it('is unknown, never a verdict, when no rate connects the currencies', () => {
    const noRates = fxFromQuotes('USD', {});
    const scores = scoreNotice(organization(), notice, [requirement()], noRates, now);
    expect(scores.compliance).toMatchObject({ status: 'incomplete', satisfied: 0 });
    expect(scores.match.hardEligibilityPass).toBeNull();
  });

  it('lets a declaration answer a requirement the profile cannot, marked self-declared', () => {
    const declared = organization({
      capability: { scalars: {}, collections: {} },
      declarations: new Map([['crit-turnover', 'yes']]),
    });
    expect(scoreNotice(declared, notice, [requirement()], fx, now).compliance).toMatchObject({
      status: 'eligible',
      selfDeclared: true,
    });
  });

  it('never lets a declaration overrule what the profile decides', () => {
    const short = organization({
      capability: {
        scalars: { annual_turnover_avg: { amount: 10, currency: 'USD' } },
        collections: {},
      },
      declarations: new Map([['crit-turnover', 'yes']]),
    });
    expect(scoreNotice(short, notice, [requirement()], fx, now).compliance).toMatchObject({
      status: 'blocked',
      selfDeclared: false,
    });
  });

  it('reads the rows the live assessment reads: switch, review and bidder alike', () => {
    const rfp = requirement({ id: 'req-rfp', key: 'bid_security', sourceKind: 'rfp_section' });
    const off = scoreNotice(organization(), notice, [requirement(), rfp], fx, now, {
      rfpInTor: false,
    });
    expect(off.compliance?.requirements).toBe(1);
    const pending = requirement({ reviewStatus: 'pending' });
    expect(scoreNotice(organization(), notice, [pending], fx, now).compliance).toBeNull();
    const soleExpert = organization({ kind: 'individual' });
    const forIndividuals = { ...notice, audience: 'individual' as const };
    expect(scoreNotice(soleExpert, forIndividuals, [requirement()], fx, now).compliance).toBeNull();
  });

  it('writes no readiness row without usable requirements: missing means not assessed', () => {
    const unverified = requirement({ grounding: 'not_found' });
    const scores = scoreNotice(organization(), notice, [unverified], fx, now);
    expect(scores.compliance).toBeNull();
    expect(scores.match.score).toBeGreaterThanOrEqual(0);
  });

  it('leaves out and counts a stored expression that no longer validates', () => {
    const broken = requirement({
      id: 'req-2',
      key: 'bid_security',
      expression: { kind: 'scalar', key: '', op: '>=', value: 1 },
    });
    const scores = scoreNotice(organization(), notice, [requirement(), broken], fx, now);
    expect(scores.invalidRequirements).toBe(1);
    expect(scores.compliance?.requirements).toBe(1);
  });

  it('holds a criterion the tender leaves open at incomplete, however strong the profile', () => {
    const open = requirement({ ambiguityFlags: ['threshold_unclear'] });
    expect(scoreNotice(organization(), notice, [open], fx, now).compliance).toMatchObject({
      status: 'incomplete',
      satisfied: 0,
    });
  });

  it('applies no audience gate for an organization that declared no kind', () => {
    const individualNotice = { ...notice, audience: 'individual' as const };
    const firm = scoreNotice(organization(), individualNotice, [], fx, now);
    const unknownKind = scoreNotice(organization({ kind: null }), individualNotice, [], fx, now);
    expect(unknownKind.match.score).toBeGreaterThanOrEqual(firm.match.score);
  });
});

class MemoryAnswerCache extends AnswerCacheStore {
  sweeps = 0;

  constructor(private readonly result: CacheSweep) {
    super();
  }

  sweep(): Promise<CacheSweep> {
    this.sweeps += 1;
    return Promise.resolve(this.result);
  }
}

describe('ExpireAnswerCacheHandler', () => {
  it("runs the cache's own sweep once and reports both counts", async () => {
    const store = new MemoryAnswerCache({ expired: 2500, pruned: 3 });
    const handler = new ExpireAnswerCacheHandler(store);
    await expect(handler.handle()).resolves.toEqual({ expired: 2500, pruned: 3 });
    expect(store.sweeps).toBe(1);
  });
});
