import { Injectable, Module } from '@nestjs/common';

import {
  type BoundHandler,
  type QueueProcessor,
  queueProcessor,
  queueProcessorToken,
} from '../../runtime/handler.js';
import {
  AnswerCacheStore,
  DrizzleAnswerCacheStore,
  ExpireAnswerCacheHandler,
} from './expire-answer-cache.handler.js';
import { DrizzleFirmStore, FirmStore, MergeCompaniesHandler } from './merge-companies.handler.js';
import { PruneOutOfScopeHandler } from './prune-out-of-scope.handler.js';
import { DrizzlePruneStore, PruneStore } from './prune-store.js';
import {
  DrizzleReservationStore,
  ReclaimTokenReservationsHandler,
  ReservationStore,
} from './reclaim-token-reservations.handler.js';
import { RecomputeScoresHandler } from './recompute-scores.handler.js';
import { DrizzleScoreStore, ScoreStore } from './score-store.js';
import {
  DrizzleScreeningStore,
  ScreeningStore,
  ScreenOrganizationsHandler,
} from './screen-organizations.handler.js';

@Injectable()
export class MaintenanceProcessor implements QueueProcessor {
  readonly queue = 'maintenance';
  readonly handlers: ReadonlyMap<string, BoundHandler>;

  constructor(
    prune: PruneOutOfScopeHandler,
    answers: ExpireAnswerCacheHandler,
    scores: RecomputeScoresHandler,
    reservations: ReclaimTokenReservationsHandler,
    screening: ScreenOrganizationsHandler,
    firms: MergeCompaniesHandler,
  ) {
    this.handlers = queueProcessor('maintenance', {
      'prune-out-of-scope': (payload, context) => prune.handle(payload, context),
      'expire-answer-cache': () => answers.handle(),
      'recompute-scores': (payload, context) => scores.handle(payload, context),
      'reclaim-token-reservations': (payload, context) => reservations.handle(payload, context),
      'screen-organizations': (payload) => screening.handle(payload),
      'merge-companies': (payload, context) => firms.handle(payload, context),
    }).handlers;
  }
}

/**
 * Scope pruning, cache expiry, score recomputation, orphaned token
 * reservations, sanctions screening (L-07, L-37, L-27/L-32, L-40, M3 §5) and
 * which award spellings are one firm.
 */
@Module({
  providers: [
    { provide: PruneStore, useClass: DrizzlePruneStore },
    { provide: AnswerCacheStore, useClass: DrizzleAnswerCacheStore },
    { provide: ScoreStore, useClass: DrizzleScoreStore },
    { provide: ReservationStore, useClass: DrizzleReservationStore },
    { provide: ScreeningStore, useClass: DrizzleScreeningStore },
    { provide: FirmStore, useClass: DrizzleFirmStore },
    PruneOutOfScopeHandler,
    ExpireAnswerCacheHandler,
    RecomputeScoresHandler,
    ReclaimTokenReservationsHandler,
    ScreenOrganizationsHandler,
    MergeCompaniesHandler,
    MaintenanceProcessor,
    { provide: queueProcessorToken('maintenance'), useExisting: MaintenanceProcessor },
  ],
})
export class MaintenanceModule {}
