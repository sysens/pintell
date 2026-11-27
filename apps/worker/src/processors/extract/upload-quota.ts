import { planDocument } from '@pintell/ai/extraction';
import {
  type Database,
  releaseTokens,
  reserveTokens,
  resolveTokenLimit,
  settleTokens,
  usagePeriod,
} from '@pintell/db';
import { organizations, quotaPolicy } from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
import { extractionCallTokens, planCalls } from './call-estimate.js';

/** A granted reservation; settle or release must pass it back unchanged. */
export interface QuotaReservation {
  readonly organizationId: string;
  readonly period: string;
  readonly tokens: number;
}

/** Used when the seeded quota_policy row is missing; matches its column default. */
const FALLBACK_MONTHLY_TOKENS = 500_000;

/**
 * The worst case one L3 pass over a private upload can bill: the requests the
 * document's own plan makes (`planDocument`, the plan the pass follows) — the
 * whole document, or each chunk it selects, read by `requests` requests
 * (`RequirementExtractor.requests`: three for the full answer on Anthropic's
 * API, one for the positions of an expert search) — each with its whole
 * output budget. Reserving for the plan rather than for the most chunks any
 * document could have keeps a short Terms of Reference from being refused for
 * what a 150-page Request for Proposals would cost.
 */
export function uploadReservationTokens(canonicalText: string, requests: number): number {
  const tokens = planCalls(planDocument(canonicalText), requests).reduce(
    (sum, call) => sum + call.inputTokens + call.maxOutputTokens,
    0,
  );
  // A document with nothing worth a request still holds the smallest one.
  return Math.max(tokens, extractionCallTokens(0));
}

/**
 * The organization's monthly token budget for model work done on its behalf.
 * A vendor's upload is read by a paid model for that vendor alone, so it is
 * charged like a chat question: reserve the worst case before the call,
 * settle the real usage after it, release on failure (the API's quota rules).
 */
export abstract class UploadQuota {
  /** Null when the budget cannot hold `tokens` more this period (or the organization is gone). */
  abstract reserve(
    organizationId: string,
    tokens: number,
    now: Date,
  ): Promise<QuotaReservation | null>;
  abstract settle(
    reservation: QuotaReservation,
    inputTokens: number,
    outputTokens: number,
  ): Promise<void>;
  abstract release(reservation: QuotaReservation): Promise<void>;
}

@Injectable()
export class DrizzleUploadQuota extends UploadQuota {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async reserve(
    organizationId: string,
    tokens: number,
    now: Date,
  ): Promise<QuotaReservation | null> {
    const [organization] = await this.db
      .select({ plan: organizations.plan, tokenLimitOverride: organizations.tokenLimitOverride })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    if (organization === undefined) {
      return null;
    }
    const [policy] = await this.db
      .select({
        defaultMonthlyTokens: quotaPolicy.defaultMonthlyTokens,
        planLimits: quotaPolicy.planLimits,
      })
      .from(quotaPolicy)
      .limit(1);
    const limit = resolveTokenLimit(
      organization,
      policy ?? { defaultMonthlyTokens: FALLBACK_MONTHLY_TOKENS, planLimits: {} },
    );
    const period = usagePeriod(now);
    const result = await reserveTokens(this.db, { organizationId, period, tokens, limit });
    return result.granted ? { organizationId, period, tokens } : null;
  }

  async settle(
    reservation: QuotaReservation,
    inputTokens: number,
    outputTokens: number,
  ): Promise<void> {
    await settleTokens(this.db, {
      organizationId: reservation.organizationId,
      period: reservation.period,
      reserved: reservation.tokens,
      inputTokens,
      outputTokens,
    });
  }

  async release(reservation: QuotaReservation): Promise<void> {
    await releaseTokens(this.db, {
      organizationId: reservation.organizationId,
      period: reservation.period,
      reserved: reservation.tokens,
    });
  }
}
