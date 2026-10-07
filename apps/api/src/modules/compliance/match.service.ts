import { m3Rules } from '@pintell/domain/compliance';
import { Injectable } from '@nestjs/common';
import { ensureError, type MatchScore } from '@pintell/contracts';
import { singleBid } from '@pintell/domain/compliance';
import { InjectPinoLogger } from 'nestjs-pino';

import type { LogSink } from '../../common/logging/log-sink.js';
import {
  bidderContext,
  complianceScoreRow,
  evaluables,
  runAssessment,
} from './assessment-engine.js';
import { ComplianceContextService, declarationMap } from './compliance-context.service.js';
import { scoreFor, toMatchRow, toMatchView } from './match-view.js';
import { ScoresRepository } from './scores.repository.js';

/**
 * `GET /v1/tenders/:id/match` (L-32, technical task Module 2): sector,
 * experience, geography and financial fit of the active organization, with
 * the fresh compliance assessment as its eligibility gate. Both results are
 * cached for list views on the way out.
 */
@Injectable()
export class MatchService {
  constructor(
    private readonly contexts: ComplianceContextService,
    private readonly scores: ScoresRepository,
    @InjectPinoLogger(MatchService.name) private readonly logger: LogSink,
  ) {}

  async match(organizationId: string, noticeId: string): Promise<MatchScore> {
    const context = await this.contexts.load(noticeId, organizationId);
    const run = runAssessment(
      evaluables(context.visible.rows, 'en'),
      singleBid(context.vendor.capability, context.vendor.name),
      declarationMap(context.declarations, context.visible.rows),
      context.fx,
      bidderContext(context.notice, context.vendor),
      m3Rules(context.notice.publishedOn, new Date(), context.notice.source),
    );
    const computedAt = new Date();
    const result = scoreFor(context.notice, context.vendor, run.final, context.fx, computedAt);
    try {
      await Promise.all([
        this.scores.saveCompliance(
          organizationId,
          noticeId,
          complianceScoreRow(run.final, computedAt),
        ),
        this.scores.saveMatch(organizationId, noticeId, toMatchRow(result, computedAt)),
      ]);
    } catch (error) {
      this.logger.warn(
        { err: ensureError(error), organizationId, noticeId },
        'match score cache not written',
      );
    }
    return toMatchView(noticeId, result, computedAt);
  }
}
