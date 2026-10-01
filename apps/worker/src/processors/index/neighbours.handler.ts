import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { JobResult } from '../../runtime/handler.js';
import { type NeighbourFinder, SIMILAR_AWARDS } from './index-config.js';
import { IndexStore } from './index-store.js';

/**
 * Precomputes one notice's similar-award neighbours (L-39): representative
 * passages by rarity × topicality, award chunks of the same direction only,
 * replaced in one transaction. Reads vectors already stored — no embedding
 * call, so no paid switch.
 */
@Injectable()
export class ComputeNeighboursHandler {
  constructor(@Inject(SIMILAR_AWARDS) private readonly neighbours: NeighbourFinder) {}

  async handle(payload: JobPayload<'compute-neighbours'>): Promise<JobResult> {
    const outcome = await this.neighbours.compute(payload.noticeId);
    switch (outcome.status) {
      case 'computed':
        return {
          status: outcome.status,
          neighbours: outcome.neighbours,
          passages: outcome.passages.length,
        };
      case 'ineligible':
        return { status: outcome.status, reason: outcome.reason };
      case 'no_passages':
      case 'missing_notice':
        return { status: outcome.status };
    }
  }
}

/**
 * Walks each HNSW graph once so its pages stay resident: the legacy
 * deployment measured the first vector query after an idle spell at 2.1 s
 * and every one after it at 32 ms (D63). Queries with a stored vector; never
 * an embedding call.
 */
@Injectable()
export class WarmVectorIndexesHandler {
  constructor(private readonly store: IndexStore) {}

  async handle(): Promise<JobResult> {
    const started = performance.now();
    const warmed = await this.store.warm();
    return { warmed: [...warmed], durationMs: Math.round(performance.now() - started) };
  }
}
