import { Inject, Injectable } from '@nestjs/common';
import { type Plan, PLANS, type QuotaPolicy, type QuotaPolicyBody } from '@pintell/contracts';
import type { QuotaPolicyLimits } from '@pintell/db';

import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { invalidField } from '../shared/errors.js';
import { OrganizationActivityRepository } from './organization-activity.repository.js';
import type { AuditWriter } from './organization-review.service.js';
import { policyLimits } from './organizations.service.js';

export type PolicyStore = Pick<
  OrganizationActivityRepository,
  'transaction' | 'policy' | 'savePolicy'
>;

/** Each plan's allowance as it applies today: its own limit, else the policy default. */
export function planAllowances(limits: QuotaPolicyLimits): Record<Plan, number> {
  const allowances: Record<Plan, number> = { trial: 0, standard: 0, enterprise: 0 };
  for (const plan of PLANS) {
    allowances[plan] = limits.planLimits[plan] ?? limits.defaultMonthlyTokens;
  }
  return allowances;
}

/**
 * `GET/PUT /v1/console/quota-policy` (L-40, L-51). The quota engine has no
 * unlimited mode (`resolveTokenLimit` always yields a number), so a `null`
 * plan limit is refused rather than stored as something else. Replicas cache
 * the policy for 30 s (`DrizzleQuotaStore`), so a change reaches every chat
 * request within that time.
 */
@Injectable()
export class QuotaPolicyService {
  constructor(
    @Inject(OrganizationActivityRepository) private readonly store: PolicyStore,
    @Inject(AuditService) private readonly audit: AuditWriter,
  ) {}

  async get(): Promise<QuotaPolicy> {
    const row = await this.store.policy();
    const monthlyTokens = planAllowances(policyLimits(row));
    if (row === null) {
      return { monthlyTokens, updatedAt: null, updatedBy: null };
    }
    return {
      monthlyTokens,
      updatedAt: row.updatedAt.toISOString(),
      updatedBy: row.updatedById === null ? null : { id: row.updatedById, name: row.updatedByName },
    };
  }

  async replace(body: QuotaPolicyBody, actor: ConsoleActor): Promise<QuotaPolicy> {
    const next: Record<Plan, number> = { trial: 0, standard: 0, enterprise: 0 };
    for (const plan of PLANS) {
      const limit = body.monthlyTokens[plan];
      if (limit === null) {
        throw invalidField(
          `monthlyTokens.${plan}`,
          'unsupported',
          'Every plan needs a monthly limit; unlimited plans are not supported.',
        );
      }
      next[plan] = limit;
    }
    const before = planAllowances(policyLimits(await this.store.policy()));
    await this.store.transaction(async (tx) => {
      await this.store.savePolicy(next, actor.userId, tx);
      await this.audit.record(
        auditEntry(actor, {
          action: 'quota_policy.update',
          targetType: 'quota_policy',
          targetId: '1',
          metadata: { before, after: next },
        }),
        tx,
      );
    });
    return this.get();
  }
}
