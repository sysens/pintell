import { describe, expect, it } from 'vitest';

import { actor, AuditRecorder, FakeTransactions } from '../testing/console-fakes.js';
import type { PolicyRow } from './organization-activity.repository.js';
import { FALLBACK_MONTHLY_TOKENS, policyLimits } from './organizations.service.js';
import { planAllowances, type PolicyStore, QuotaPolicyService } from './quota-policy.service.js';

const stored: PolicyRow = {
  defaultMonthlyTokens: 400_000,
  planLimits: { standard: 1_000_000 },
  updatedAt: new Date('2026-09-20T09:00:00.000Z'),
  updatedById: 'user_admin',
  updatedByName: 'Dilnoza',
};

function setup(initial: PolicyRow | null) {
  let row = initial;
  const saved: Record<string, number>[] = [];
  const transactions = new FakeTransactions();
  const store: PolicyStore = {
    transaction: transactions.run,
    policy: () => Promise.resolve(row),
    savePolicy: (planLimits, updatedByUserId) => {
      saved.push(planLimits);
      row = {
        defaultMonthlyTokens: row?.defaultMonthlyTokens ?? FALLBACK_MONTHLY_TOKENS,
        planLimits,
        updatedAt: new Date('2026-09-24T10:00:00.000Z'),
        updatedById: updatedByUserId,
        updatedByName: 'Operator',
      };
      return Promise.resolve();
    },
  };
  const audit = new AuditRecorder();
  return { service: new QuotaPolicyService(store, audit), audit, saved, transactions };
}

describe('planAllowances', () => {
  it('gives each plan its own limit, else the policy default', () => {
    expect(planAllowances(policyLimits(stored))).toEqual({
      trial: 400_000,
      standard: 1_000_000,
      enterprise: 400_000,
    });
  });

  it('falls back to the seed default when the policy row is missing', () => {
    expect(planAllowances(policyLimits(null))).toEqual({
      trial: FALLBACK_MONTHLY_TOKENS,
      standard: FALLBACK_MONTHLY_TOKENS,
      enterprise: FALLBACK_MONTHLY_TOKENS,
    });
  });

  it('refuses a malformed stored limit instead of computing with it', () => {
    const broken = { ...stored, planLimits: { standard: -5 } };
    expect(() => policyLimits(broken)).toThrow();
  });
});

describe('QuotaPolicyService', () => {
  it('reports the allowances with who changed them last', async () => {
    const { service } = setup(stored);
    await expect(service.get()).resolves.toEqual({
      monthlyTokens: { trial: 400_000, standard: 1_000_000, enterprise: 400_000 },
      updatedAt: '2026-09-20T09:00:00.000Z',
      updatedBy: { id: 'user_admin', name: 'Dilnoza' },
    });
  });

  it('answers the fallback with no author before the seed has run', async () => {
    const { service } = setup(null);
    const policy = await service.get();
    expect(policy.updatedAt).toBeNull();
    expect(policy.updatedBy).toBeNull();
    expect(policy.monthlyTokens.trial).toBe(FALLBACK_MONTHLY_TOKENS);
  });

  it('saves every plan limit and audits the before and after in one transaction', async () => {
    const { service, audit, saved, transactions } = setup(stored);
    const next = { trial: 50_000, standard: 2_000_000, enterprise: 10_000_000 };
    const policy = await service.replace({ monthlyTokens: next }, actor);

    expect(saved).toEqual([next]);
    expect(transactions.committed).toBe(1);
    expect(audit.actions()).toEqual(['quota_policy.update']);
    expect(audit.entries[0]).toMatchObject({
      targetType: 'quota_policy',
      targetId: '1',
      metadata: {
        before: { trial: 400_000, standard: 1_000_000, enterprise: 400_000 },
        after: next,
      },
    });
    expect(policy.monthlyTokens).toEqual(next);
    expect(policy.updatedBy?.id).toBe('user_operator');
  });

  it('refuses an unlimited plan: the quota engine always needs a number', async () => {
    const { service, saved, audit } = setup(stored);
    const error = await service
      .replace({ monthlyTokens: { trial: 1, standard: null, enterprise: 1 } }, actor)
      .catch((caught: Error) => caught);
    expect(error).toMatchObject({
      code: 'invalid',
      status: 400,
      fields: [{ path: 'monthlyTokens.standard', code: 'unsupported' }],
    });
    expect(saved).toEqual([]);
    expect(audit.entries).toEqual([]);
  });
});
