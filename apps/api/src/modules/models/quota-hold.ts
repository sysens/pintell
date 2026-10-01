import { type CallMeta, totalInputTokens } from '@pintell/ai';
import { ensureError } from '@pintell/contracts';

import type { LogSink } from '../../common/logging/log-sink.js';
import type {
  TokenQuotaService,
  TokenReservation,
  TokenUsageReport,
} from '../../infrastructure/quota/token-quota.service.js';

/**
 * Characters per token assumed when a prompt is estimated before it exists.
 * Deliberately pessimistic: Uzbek and Russian tokenise denser than English,
 * and an estimate that is too small lets a request overshoot the allowance.
 */
export const CHARS_PER_TOKEN = 3;

export function tokensForChars(chars: number): number {
  return Math.max(1, Math.ceil(chars / CHARS_PER_TOKEN));
}

/** Usage as the quota counts it: the whole prompt (cached or not) and the output. */
export function usageOf(meta: CallMeta): TokenUsageReport {
  return { inputTokens: totalInputTokens(meta.usage), outputTokens: meta.usage.outputTokens };
}

/**
 * One reservation held across a streamed model call. Exactly one of `settle`
 * or `release` takes effect; later calls are no-ops, so the stream's normal
 * path, its error path and the controller's final guard can all call them
 * without double-counting. A failure to write is logged, never thrown into a
 * stream that has already answered the reader.
 */
export class QuotaHold {
  private finished = false;

  constructor(
    private readonly quota: Pick<TokenQuotaService, 'settle' | 'release'>,
    readonly reservation: TokenReservation,
    private readonly logger: LogSink,
  ) {}

  get isOpen(): boolean {
    return !this.finished;
  }

  async settle(usage: TokenUsageReport): Promise<void> {
    if (this.finished) {
      return;
    }
    this.finished = true;
    try {
      await this.quota.settle(this.reservation, usage);
    } catch (error) {
      this.logger.error(
        { err: ensureError(error), organizationId: this.reservation.organizationId, usage },
        'token usage could not be settled; the hold stays until the stale-reservation sweep frees it',
      );
    }
  }

  async release(): Promise<void> {
    if (this.finished) {
      return;
    }
    this.finished = true;
    try {
      await this.quota.release(this.reservation);
    } catch (error) {
      this.logger.error(
        { err: ensureError(error), organizationId: this.reservation.organizationId },
        'token reservation could not be released; the stale-reservation sweep frees it',
      );
    }
  }
}

/**
 * What an aborted call is charged: the prompt as estimated and the text the
 * reader actually received. The provider bills a cancelled stream for what it
 * produced, and the SDK reports no usage for it.
 */
export function abortedUsage(promptTokens: number, streamedChars: number): TokenUsageReport {
  return { inputTokens: promptTokens, outputTokens: Math.ceil(streamedChars / CHARS_PER_TOKEN) };
}
