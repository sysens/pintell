import { Injectable } from '@nestjs/common';
import { datedFxRates, type FxRates } from '@pintell/domain/compliance';
import { z } from 'zod';

import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { ScoresRepository } from './scores.repository.js';

/** Rates are daily reference rates; an hour-old copy is the same table. */
const FX_TTL_SECONDS = 3600;
const quotesSchema = z.record(
  z.string().regex(/^[A-Z]{3}$/),
  z.object({
    unitsPerUsd: z.number().positive(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
);

/**
 * Exchange rates for verdicts and match scores (R8), one object for both so
 * they can never convert differently. Built from `fx_rates` (units per USD,
 * refreshed daily by the worker from the ECB and the Central Bank of
 * Uzbekistan), dated: a rate older than a week is known and still not used
 * (`stale_rate`), and every conversion carries the day its rate was
 * published. A currency without a rate stays unconvertible and its comparison
 * `unknown` with `currency_mismatch`.
 */
@Injectable()
export class FxRatesService {
  constructor(
    private readonly scores: ScoresRepository,
    private readonly cache: CacheService,
  ) {}

  async current(now: Date = new Date()): Promise<FxRates> {
    const quotes = await this.cache.getOrLoad(
      { namespace: 'fx:dated', key: 'usd', ttlSeconds: FX_TTL_SECONDS, schema: quotesSchema },
      () => this.scores.latestQuotes(),
    );
    return datedFxRates(quotes, now);
  }
}
