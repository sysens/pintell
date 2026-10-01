import type { ExtractionLayer } from '@pintell/contracts';
import type { ExtractionSpend } from '@pintell/db';
import { type EnvSource, extractionSpendEnv, parseEnv } from '@pintell/server-kit';
import { Inject, Injectable } from '@nestjs/common';

import { ExtractionStore } from './extraction-store.js';

/** `SpendCaps`, parsed once when the extraction module is built. */
export const EXTRACTION_SPEND_CAPS = Symbol('ExtractionSpendCaps');

/** The ceilings on public (non-upload) extraction spend, in US dollars. */
export interface SpendCaps {
  readonly dailyUsd: number;
  readonly monthlyUsd: number;
}

export type CapReached = 'daily' | 'monthly';

export function spendCaps(source?: EnvSource): SpendCaps {
  const env = parseEnv(extractionSpendEnv, source);
  return { dailyUsd: env.EXTRACTION_DAILY_CAP_USD, monthlyUsd: env.EXTRACTION_MONTHLY_CAP_USD };
}

/** Which ceiling the spend has reached, the month's first; null while both leave room. */
export function capReached(spend: ExtractionSpend, caps: SpendCaps): CapReached | null {
  if (spend.monthUsd >= caps.monthlyUsd) {
    return 'monthly';
  }
  return spend.todayUsd >= caps.dailyUsd ? 'daily' : null;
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

/**
 * The ceiling check the extraction handlers share. The spend is read only when
 * a paid layer would run, so an L1-only deployment never queries it.
 */
@Injectable()
export class SpendGuard {
  constructor(
    private readonly store: ExtractionStore,
    @Inject(EXTRACTION_SPEND_CAPS) private readonly caps: SpendCaps,
  ) {}

  async reached(layers: readonly ExtractionLayer[], now: Date): Promise<CapReached | null> {
    if (layers.every((layer) => layer === 'L1')) {
      return null;
    }
    return capReached(await this.store.publicSpend(now), this.caps);
  }
}
