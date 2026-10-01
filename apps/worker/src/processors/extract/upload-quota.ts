import { DOCUMENT_DEFAULTS, EXTRACTION_DEFAULTS } from '@pintell/ai/extraction';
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

/** A granted reservation; settle or release must pass it back unchanged. */
export interface QuotaReservation {
  readonly organizationId: string;
  readonly period: string;
  readonly tokens: number;
}

/**
 * Conservative characters per token for the reservation. Legal English runs
 * nearer four; three over-reserves slightly, and the settle step then books
 * what the provider actually billed.
 */
const CHARS_PER_TOKEN = 3;
/** The cached system prompt plus per-call instructions, rounded up. */
const PROMPT_OVERHEAD_TOKENS = 8_000;
/** Used when the seeded quota_policy row is missing; matches its column default. */
const FALLBACK_MONTHLY_TOKENS = 500_000;

function callTokens(sourceChars: number): number {
  return (
    Math.ceil(sourceChars / CHARS_PER_TOKEN) +
    PROMPT_OVERHEAD_TOKENS +
    EXTRACTION_DEFAULTS.maxTokens
  );
}

/**
 * The worst case one L3 pass over a private upload can bill, following
 * `planDocument`: the whole document in one request below the whole-document
 * threshold, otherwise at most `maxChunks` chunk requests.
 */
export function uploadReservationTokens(documentChars: number): number {
  if (documentChars <= DOCUMENT_DEFAULTS.wholeDocumentChars) {
    return callTokens(documentChars);
  }
  return DOCUMENT_DEFAULTS.maxChunks * callTokens(DOCUMENT_DEFAULTS.chunkChars);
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
