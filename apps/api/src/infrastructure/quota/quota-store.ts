import { Injectable } from '@nestjs/common';
import { planSchema } from '@pintell/contracts';
import {
  type DatabaseHandle,
  type OrganizationQuota,
  type QuotaPolicyLimits,
  releaseTokens,
  type ReleaseTokensInput,
  type ReserveResult,
  reserveTokens,
  type ReserveTokensInput,
  settleTokens,
  type SettleTokensInput,
  type UsageSnapshot,
} from '@pintell/db';
import { organizations, quotaPolicy, tokenUsage } from '@pintell/db/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { InjectPinoLogger } from 'nestjs-pino';
import { z } from 'zod';

import type { LogSink } from '../../common/logging/log-sink.js';
import { InjectDatabase } from '../database/database.module.js';

/** Token of the `QuotaStore`; tests substitute an in-memory one. */
export const QUOTA_STORE = Symbol('QUOTA_STORE');

/** Persistence behind `TokenQuotaService`: the atomic helpers of @pintell/db and three reads. */
export interface QuotaStore {
  /** Null when the organization does not exist or was deleted. */
  organizationQuota(organizationId: string): Promise<OrganizationQuota | null>;
  policy(): Promise<QuotaPolicyLimits>;
  usage(organizationId: string, period: string): Promise<UsageSnapshot>;
  reserve(input: ReserveTokensInput): Promise<ReserveResult>;
  settle(input: SettleTokensInput): Promise<void>;
  release(input: ReleaseTokensInput): Promise<void>;
}

/** Seed default (legacy CHAT_MONTHLY_TOKEN_LIMIT), used only if the policy row is missing. */
const FALLBACK_POLICY: QuotaPolicyLimits = { defaultMonthlyTokens: 500_000, planLimits: {} };
/** The console edits the policy rarely; a short memo spares a query per chat question. */
const POLICY_TTL_MS = 30_000;

const planLimitsSchema = z.partialRecord(planSchema, z.number().int().nonnegative());

@Injectable()
export class DrizzleQuotaStore implements QuotaStore {
  private cachedPolicy: { readonly value: QuotaPolicyLimits; readonly expiresAt: number } | null =
    null;

  constructor(
    @InjectDatabase() private readonly database: DatabaseHandle,
    @InjectPinoLogger(DrizzleQuotaStore.name) private readonly logger: LogSink,
  ) {}

  async organizationQuota(organizationId: string): Promise<OrganizationQuota | null> {
    const [row] = await this.database.db
      .select({ plan: organizations.plan, tokenLimitOverride: organizations.tokenLimitOverride })
      .from(organizations)
      .where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async policy(): Promise<QuotaPolicyLimits> {
    const now = Date.now();
    if (this.cachedPolicy !== null && this.cachedPolicy.expiresAt > now) {
      return this.cachedPolicy.value;
    }
    const [row] = await this.database.db
      .select({
        defaultMonthlyTokens: quotaPolicy.defaultMonthlyTokens,
        planLimits: quotaPolicy.planLimits,
      })
      .from(quotaPolicy)
      .where(eq(quotaPolicy.id, 1))
      .limit(1);
    if (row === undefined) {
      this.logger.warn({}, 'quota_policy row is missing (run the seed); using the seed default');
    }
    // JSONB is validated on read too: a malformed limit must not become NaN arithmetic.
    const value =
      row === undefined
        ? FALLBACK_POLICY
        : {
            defaultMonthlyTokens: row.defaultMonthlyTokens,
            planLimits: planLimitsSchema.parse(row.planLimits),
          };
    this.cachedPolicy = { value, expiresAt: now + POLICY_TTL_MS };
    return value;
  }

  async usage(organizationId: string, period: string): Promise<UsageSnapshot> {
    const [row] = await this.database.db
      .select({ usedTokens: tokenUsage.usedTokens, reservedTokens: tokenUsage.reservedTokens })
      .from(tokenUsage)
      .where(and(eq(tokenUsage.organizationId, organizationId), eq(tokenUsage.period, period)))
      .limit(1);
    // No row yet this month means nothing spent; a read never creates one.
    return row ?? { usedTokens: 0, reservedTokens: 0 };
  }

  reserve(input: ReserveTokensInput): Promise<ReserveResult> {
    return reserveTokens(this.database.db, input);
  }

  settle(input: SettleTokensInput): Promise<void> {
    return settleTokens(this.database.db, input);
  }

  release(input: ReleaseTokensInput): Promise<void> {
    return releaseTokens(this.database.db, input);
  }
}
