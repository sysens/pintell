import { Inject, Injectable } from '@nestjs/common';
import type { Quota } from '@pintell/contracts';
import { resolveTokenLimit, usagePeriod } from '@pintell/db';

import { AppError } from '../../common/errors/app-error.js';
import { QUOTA_STORE, type QuotaStore } from './quota-store.js';

/**
 * Tokens held against an organization's monthly allowance for one model call.
 * Exactly one of `settle` or `release` must follow; the service enforces it.
 */
export interface TokenReservation {
  readonly organizationId: string;
  /** The period the tokens were reserved in; settling uses it even across a month boundary. */
  readonly period: string;
  readonly reserved: number;
}

export interface TokenUsageReport {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

/** First instant of the next UTC month: when the allowance resets. */
export function periodEnd(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1));
}

/**
 * Per-organization monthly token budget (legacy L-40, fixed): a request reserves
 * its worst case in one conditional UPDATE, so concurrent requests can never
 * overshoot the limit together, then settles what the model actually used.
 *
 *   const reservation = await quota.reserve(organizationId, estimate);
 *   try { …model call…; await quota.settle(reservation, usage); }
 *   catch (error) { await quota.release(reservation); throw error; }
 *
 * The limit is `organizations.token_limit_override ?? quota_policy.plan_limits[plan]
 * ?? quota_policy.default_monthly_tokens`.
 */
@Injectable()
export class TokenQuotaService {
  private readonly finalized = new WeakSet<TokenReservation>();

  constructor(@Inject(QUOTA_STORE) private readonly store: QuotaStore) {}

  /** This period's standing, as `/v1/me` and `/v1/organization/usage` report it. */
  async getQuota(organizationId: string, at: Date = new Date()): Promise<Quota> {
    const period = usagePeriod(at);
    const [limit, usage] = await Promise.all([
      this.limitOf(organizationId),
      this.store.usage(organizationId, period),
    ]);
    return {
      period,
      limit,
      used: usage.usedTokens,
      reserved: usage.reservedTokens,
      remaining: Math.max(limit - usage.usedTokens - usage.reservedTokens, 0),
      resetsAt: periodEnd(at).toISOString(),
    };
  }

  /**
   * Reserves `tokens` (prompt estimate + max output) or throws `quota_exhausted`
   * (429, `Retry-After` = seconds until the allowance resets).
   */
  async reserve(
    organizationId: string,
    tokens: number,
    at: Date = new Date(),
  ): Promise<TokenReservation> {
    if (!Number.isSafeInteger(tokens) || tokens < 1) {
      throw new RangeError(`A reservation needs a positive whole number of tokens, got ${tokens}`);
    }
    const period = usagePeriod(at);
    const limit = await this.limitOf(organizationId);
    const result = await this.store.reserve({ organizationId, period, tokens, limit });
    if (!result.granted) {
      const retryAfterSeconds = Math.ceil((periodEnd(at).getTime() - at.getTime()) / 1000);
      throw new AppError('quota_exhausted', 429, undefined, { retryAfterSeconds });
    }
    return { organizationId, period, reserved: tokens };
  }

  /** Records what the call cost (even beyond the reservation: it was billed) and frees the hold. */
  async settle(reservation: TokenReservation, usage: TokenUsageReport): Promise<void> {
    this.finalize(reservation);
    await this.store.settle({
      organizationId: reservation.organizationId,
      period: reservation.period,
      reserved: reservation.reserved,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    });
  }

  /** Frees the hold unused: the request failed before the model was reached. */
  async release(reservation: TokenReservation): Promise<void> {
    this.finalize(reservation);
    await this.store.release({
      organizationId: reservation.organizationId,
      period: reservation.period,
      reserved: reservation.reserved,
    });
  }

  /**
   * Reserve → run → settle, releasing the hold if `run` throws. For streamed answers
   * that settle later, use `reserve` / `settle` / `release` directly.
   */
  async withReservation<Value>(
    organizationId: string,
    tokens: number,
    run: (reservation: TokenReservation) => Promise<{ value: Value; usage: TokenUsageReport }>,
  ): Promise<Value> {
    const reservation = await this.reserve(organizationId, tokens);
    let outcome: { value: Value; usage: TokenUsageReport };
    try {
      outcome = await run(reservation);
    } catch (error) {
      await this.release(reservation);
      throw error;
    }
    await this.settle(reservation, outcome.usage);
    return outcome.value;
  }

  private async limitOf(organizationId: string): Promise<number> {
    const [organization, policy] = await Promise.all([
      this.store.organizationQuota(organizationId),
      this.store.policy(),
    ]);
    if (organization === null) {
      throw new AppError('organization_required', 403);
    }
    return resolveTokenLimit(organization, policy);
  }

  private finalize(reservation: TokenReservation): void {
    if (this.finalized.has(reservation)) {
      throw new RangeError('A token reservation was settled or released twice');
    }
    this.finalized.add(reservation);
  }
}
