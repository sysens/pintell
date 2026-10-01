import type {
  OrganizationQuota,
  QuotaPolicyLimits,
  ReleaseTokensInput,
  ReserveResult,
  ReserveTokensInput,
  SettleTokensInput,
  UsageSnapshot,
} from '@pintell/db';
import { describe, expect, it } from 'vitest';

import { AppError } from '../../common/errors/app-error.js';
import type { QuotaStore } from './quota-store.js';
import { periodEnd, TokenQuotaService } from './token-quota.service.js';

/** The token_usage and token_reservations semantics of @pintell/db, in memory. */
class MemoryQuotaStore implements QuotaStore {
  readonly usageRows = new Map<
    string,
    UsageSnapshot & { input: number; output: number; requests: number; holds: number[] }
  >();
  organizations = new Map<string, OrganizationQuota>([
    ['org_trial', { plan: 'trial', tokenLimitOverride: null }],
    ['org_custom', { plan: 'trial', tokenLimitOverride: 50 }],
    ['org_new_plan', { plan: 'standard', tokenLimitOverride: null }],
  ]);
  policyLimits: QuotaPolicyLimits = { defaultMonthlyTokens: 1000, planLimits: { trial: 100 } };

  organizationQuota(organizationId: string): Promise<OrganizationQuota | null> {
    return Promise.resolve(this.organizations.get(organizationId) ?? null);
  }

  policy(): Promise<QuotaPolicyLimits> {
    return Promise.resolve(this.policyLimits);
  }

  usage(organizationId: string, period: string): Promise<UsageSnapshot> {
    const row = this.row(organizationId, period);
    return Promise.resolve({ usedTokens: row.usedTokens, reservedTokens: row.reservedTokens });
  }

  reserve(input: ReserveTokensInput): Promise<ReserveResult> {
    const row = this.row(input.organizationId, input.period);
    if (input.limit !== null && row.usedTokens + row.reservedTokens + input.tokens > input.limit) {
      return Promise.resolve({ granted: false });
    }
    row.reservedTokens += input.tokens;
    row.holds.push(input.tokens);
    return Promise.resolve({
      granted: true,
      usage: { usedTokens: row.usedTokens, reservedTokens: row.reservedTokens },
    });
  }

  settle(input: SettleTokensInput): Promise<void> {
    const row = this.row(input.organizationId, input.period);
    this.free(row, input.reserved);
    row.usedTokens += input.inputTokens + input.outputTokens;
    row.requests += 1;
    return Promise.resolve();
  }

  release(input: ReleaseTokensInput): Promise<void> {
    this.free(this.row(input.organizationId, input.period), input.reserved);
    return Promise.resolve();
  }

  /** The sweep: every hold of the row is reclaimed. */
  reclaim(organizationId: string, period: string): void {
    const row = this.row(organizationId, period);
    row.reservedTokens -= row.holds.reduce((sum, tokens) => sum + tokens, 0);
    row.holds = [];
  }

  /** Deletes one hold of this size and frees what it held; nothing when it is gone. */
  private free(row: { reservedTokens: number; holds: number[] }, reserved: number): void {
    const index = row.holds.indexOf(reserved);
    if (index >= 0) {
      row.holds.splice(index, 1);
      row.reservedTokens -= reserved;
    }
  }

  private row(organizationId: string, period: string) {
    const key = `${organizationId}/${period}`;
    let row = this.usageRows.get(key);
    if (row === undefined) {
      row = { usedTokens: 0, reservedTokens: 0, input: 0, output: 0, requests: 0, holds: [] };
      this.usageRows.set(key, row);
    }
    return row;
  }
}

const AT = new Date('2026-09-24T12:00:00Z');

function setup() {
  const store = new MemoryQuotaStore();
  return { store, quota: new TokenQuotaService(store) };
}

describe('TokenQuotaService', () => {
  it('resolves the limit as override, then plan limit, then policy default', async () => {
    const { quota } = setup();
    expect((await quota.getQuota('org_custom', AT)).limit).toBe(50);
    expect((await quota.getQuota('org_trial', AT)).limit).toBe(100);
    expect((await quota.getQuota('org_new_plan', AT)).limit).toBe(1000);
  });

  it('holds reservations until settled, then counts what was actually spent', async () => {
    const { quota } = setup();
    const reservation = await quota.reserve('org_trial', 60, AT);
    expect(await quota.getQuota('org_trial', AT)).toEqual({
      period: '2026-09',
      limit: 100,
      used: 0,
      reserved: 60,
      remaining: 40,
      resetsAt: '2026-10-01T00:00:00.000Z',
    });
    await quota.settle(reservation, { inputTokens: 30, outputTokens: 12 });
    expect(await quota.getQuota('org_trial', AT)).toMatchObject({
      used: 42,
      reserved: 0,
      remaining: 58,
    });
  });

  it('refuses a reservation that would overshoot, with Retry-After until the reset', async () => {
    const { quota } = setup();
    await quota.reserve('org_trial', 80, AT);
    const refusal = await quota.reserve('org_trial', 30, AT).then(
      () => null,
      (error: Error) => error,
    );
    expect(refusal).toBeInstanceOf(AppError);
    expect(refusal).toMatchObject({
      code: 'quota_exhausted',
      status: 429,
      retryAfterSeconds: (periodEnd(AT).getTime() - AT.getTime()) / 1000,
    });
  });

  it('never lets concurrent reservations exceed the limit together', async () => {
    const { quota } = setup();
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => quota.reserve('org_trial', 30, AT)),
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
  });

  it('releases the hold when the model call fails', async () => {
    const { quota } = setup();
    await expect(
      quota.withReservation('org_trial', 90, () => Promise.reject(new Error('model unavailable'))),
    ).rejects.toThrow('model unavailable');
    expect((await quota.getQuota('org_trial')).reserved).toBe(0);
  });

  it('settles through withReservation and returns the value', async () => {
    const { quota } = setup();
    const answer = await quota.withReservation('org_trial', 50, () =>
      Promise.resolve({ value: 'answer', usage: { inputTokens: 20, outputTokens: 5 } }),
    );
    expect(answer).toBe('answer');
    expect((await quota.getQuota('org_trial')).used).toBe(25);
  });

  it('rejects finishing a reservation twice (a leaked double settle would under-count)', async () => {
    const { quota } = setup();
    const reservation = await quota.reserve('org_trial', 10, AT);
    await quota.release(reservation);
    await expect(quota.settle(reservation, { inputTokens: 1, outputTokens: 1 })).rejects.toThrow(
      RangeError,
    );
  });

  it('records the spend of a hold settled after the sweep reclaimed it, freeing nothing twice', async () => {
    const { quota, store } = setup();
    const late = await quota.reserve('org_trial', 40, AT);
    await quota.reserve('org_trial', 30, AT);
    store.reclaim('org_trial', '2026-09');
    await quota.settle(late, { inputTokens: 5, outputTokens: 5 });
    expect(await quota.getQuota('org_trial', AT)).toMatchObject({ used: 10, reserved: 0 });
  });

  it('frees every token exactly once however holds of one size interleave with the sweep', async () => {
    const { quota, store } = setup();
    const late = await quota.reserve('org_trial', 40, AT);
    store.reclaim('org_trial', '2026-09');
    const live = await quota.reserve('org_trial', 40, AT);
    await quota.settle(late, { inputTokens: 5, outputTokens: 5 });
    await quota.release(live);
    expect(await quota.getQuota('org_trial', AT)).toMatchObject({ used: 10, reserved: 0 });
  });

  it('requires an existing organization', async () => {
    const { quota } = setup();
    await expect(quota.reserve('org_missing', 10, AT)).rejects.toMatchObject({
      code: 'organization_required',
    });
  });
});
