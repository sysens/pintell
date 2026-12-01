import { randomUUID } from 'node:crypto';

import type { ExtractionLayer } from '@pintell/contracts';
import { ceilingPassed, isAccountRefusal, type PublicSpendFeature } from '@pintell/db';
import { type EnvSource, extractionSpendEnv, parseEnv } from '@pintell/server-kit';
import { Inject, Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import { type CallShape, SMALLEST_CALL, worstCaseUsd } from './call-estimate.js';
import { SpendLedger } from './spend-ledger.js';

/** `SpendCaps`, parsed once when the extraction module is built. */
export const EXTRACTION_SPEND_CAPS = Symbol('ExtractionSpendCaps');
/** The model id the paid extract jobs call (`extractionModel`), which their holds are priced at. */
export const EXTRACTION_MODEL = Symbol('ExtractionModel');

/** The ceilings on public (non-upload) extraction spend, in US dollars. */
export interface SpendCaps {
  readonly dailyUsd: number;
  readonly monthlyUsd: number;
}

/**
 * Why a paid call may not be made. `provider`: the model provider refused the
 * account itself (no balance, a revoked key). `unpriced`: the model has no
 * published price, so what it bills could never be counted against a ceiling.
 */
export type CapReached = 'daily' | 'monthly' | 'provider' | 'unpriced';

/** How long the paid layers rest after the provider refused the account. */
export const PROVIDER_PAUSE_MS = 30 * 60_000;

/**
 * A failure that is the account's, not the tender's: reading on would fail
 * the same way for every notice. Its runs cost the notices no attempt either
 * (`@pintell/db` `publicExtractionRuns` reads such a layer as interrupted).
 */
export { isAccountRefusal } from '@pintell/db';

export function spendCaps(source?: EnvSource): SpendCaps {
  const env = parseEnv(extractionSpendEnv, source);
  return { dailyUsd: env.EXTRACTION_DAILY_CAP_USD, monthlyUsd: env.EXTRACTION_MONTHLY_CAP_USD };
}

/**
 * The layers a pass may run once a ceiling is reached: the free rule layer
 * alone. A notice keeps its L1 answer; the paid layers wait for the day or
 * the month to turn, and the sweep offers the notice again then.
 */
export function affordableLayers(
  layers: readonly ExtractionLayer[],
  cap: CapReached | null,
): readonly ExtractionLayer[] {
  return cap === null ? layers : layers.filter((layer) => layer === 'L1');
}

/** What a model call asks before it is made; the layer runners and the paid handlers hold one. */
export interface SpendGate {
  /** Holds what `calls` may bill; the reason they may not be made, or null when they may. */
  cover(calls: readonly CallShape[]): Promise<CapReached | null>;
}

/**
 * The ceiling check the extraction handlers share. `reached` is the cheap
 * look before a job starts; the binding check is `open(...).cover(calls)`
 * before every model call, which holds the call's worst case in the books
 * atomically — two slots or two replicas can never both spend the last
 * dollar. The spend is read only when a paid layer would run, so an L1-only
 * deployment never queries it.
 */
@Injectable()
export class SpendGuard {
  /** Until when the provider is left alone; one process reads every extract job. */
  #pausedUntil = 0;

  constructor(
    private readonly ledger: SpendLedger,
    @Inject(EXTRACTION_SPEND_CAPS) private readonly caps: SpendCaps,
    @Inject(EXTRACTION_MODEL) private readonly model: string,
    private readonly clock: Clock,
  ) {}

  /** Whether not even the smallest call fits any more (or none may be made at all). */
  async reached(layers: readonly ExtractionLayer[], now: Date): Promise<CapReached | null> {
    if (layers.every((layer) => layer === 'L1')) {
      return null;
    }
    const refusal = this.#refusal(now);
    if (refusal !== null) {
      return refusal;
    }
    const smallest = worstCaseUsd(this.model, [SMALLEST_CALL]);
    if (smallest === null) {
      return 'unpriced';
    }
    return ceilingPassed(await this.ledger.inFlight(now), smallest, this.caps);
  }

  /** A hold for one paid job; nothing is held until its first call is covered. */
  open(feature: PublicSpendFeature): SpendHold {
    return new SpendHold(feature, async (holdId, calls) => {
      const now = this.clock.now();
      const refusal = this.#refusal(now);
      if (refusal !== null) {
        return refusal;
      }
      const amountUsd = worstCaseUsd(this.model, calls);
      if (amountUsd === null) {
        return 'unpriced';
      }
      return amountUsd <= 0
        ? null
        : this.ledger.hold({ holdId, feature, amountUsd, ceilings: this.caps, now });
    });
  }

  /**
   * Drops a hold whose job books no run (a judgement, a public transcription:
   * their calls are booked in `ai_calls` as they return) or failed before
   * booking one.
   */
  release(hold: SpendHold): Promise<void> {
    return this.ledger.release(hold.id);
  }

  /**
   * Pauses the paid layers when a call failed for the account's sake: the
   * notices wait as they do at a spend ceiling, their attempts untouched,
   * and reading resumes on its own once the balance is topped up.
   */
  noteFailure(error: string | null, now: Date): void {
    if (isAccountRefusal(error)) {
      this.#pausedUntil = now.getTime() + PROVIDER_PAUSE_MS;
    }
  }

  #refusal(now: Date): 'provider' | null {
    return now.getTime() < this.#pausedUntil ? 'provider' : null;
  }
}

/** One job's hold on public spend, grown call by call; its id is what a finished run drops. */
export class SpendHold implements SpendGate {
  readonly id = randomUUID();

  constructor(
    readonly feature: PublicSpendFeature,
    private readonly grow: (
      holdId: string,
      calls: readonly CallShape[],
    ) => Promise<CapReached | null>,
  ) {}

  cover(calls: readonly CallShape[]): Promise<CapReached | null> {
    return this.grow(this.id, calls);
  }
}
