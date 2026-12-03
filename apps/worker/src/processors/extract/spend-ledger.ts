import {
  type Database,
  type ExtractionSpend,
  holdPublicSpend,
  type PublicSpendFeature,
  publicSpendInFlight,
  releasePublicSpendHold,
  type SpendCeilings,
} from '@pintell/db';
import { Inject, Injectable } from '@nestjs/common';

import { DATABASE } from '../../infra/tokens.js';

export interface HoldRequest {
  /** The holder's id: its first call takes the hold, every later one grows it. */
  readonly holdId: string;
  readonly feature: PublicSpendFeature;
  readonly amountUsd: number;
  readonly ceilings: SpendCeilings;
  readonly now: Date;
}

/**
 * The books the extraction ceilings are kept in: settled public spend plus
 * the holds of the jobs still running (`public_spend_holds`). A run's hold is
 * dropped in the transaction that books its cost (`ExtractionStore.finishRun`).
 */
export abstract class SpendLedger {
  /** Settled public spend of the spend day and month `now` falls in (Tashkent's), plus every live hold. */
  abstract inFlight(now: Date): Promise<ExtractionSpend>;
  /** Takes or grows the hold when it fits under both ceilings; otherwise the ceiling it would pass. */
  abstract hold(request: HoldRequest): Promise<'daily' | 'monthly' | null>;
  /** Drops a hold whose job ended without booking a run (a judgement, a failed pass). */
  abstract release(holdId: string): Promise<void>;
}

@Injectable()
export class DrizzleSpendLedger extends SpendLedger {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  inFlight(now: Date): Promise<ExtractionSpend> {
    return publicSpendInFlight(this.db, now);
  }

  async hold(request: HoldRequest): Promise<'daily' | 'monthly' | null> {
    const result = await holdPublicSpend(this.db, request);
    return result.granted ? null : result.cap;
  }

  release(holdId: string): Promise<void> {
    return releasePublicSpendHold(this.db, holdId);
  }
}
