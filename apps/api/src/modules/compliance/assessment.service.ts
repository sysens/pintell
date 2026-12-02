import { decisionRadar, m3Rules } from '@pintell/domain/compliance';
import { Injectable } from '@nestjs/common';
import {
  type AssessBody,
  type Assessment,
  type DecisionRadar,
  type DeclarationsBody,
  ensureError,
  type Locale,
} from '@pintell/contracts';
import { InjectPinoLogger } from 'nestjs-pino';

import type { Principal } from '../../common/auth/principal.js';
import { AppError } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { AuditService, type ClientInfo } from '../../infrastructure/audit/audit.service.js';
import { RadarService } from '../radar/radar.service.js';
import {
  bidderContext,
  chooseBid,
  complianceScoreRow,
  evaluables,
  runAssessment,
} from './assessment-engine.js';
import { toAssessmentView } from './assessment-view.js';
import { decisionFor } from './decision-view.js';
import {
  type ComplianceContext,
  ComplianceContextService,
  declarationMap,
} from './compliance-context.service.js';
import { KeyLabelsRepository } from './key-labels.repository.js';
import { subjectKeys } from './requirement-view.js';
import { ScoresRepository } from './scores.repository.js';
import { VendorRepository } from './vendor.repository.js';

/**
 * `POST /v1/tenders/:id/assessment` and `PUT /v1/tenders/:id/declarations`
 * (L-27, L-28). Always recomputed from the engine; `compliance_scores` is
 * written on the way out for list ordering and never read back for a verdict.
 */
@Injectable()
export class AssessmentService {
  constructor(
    private readonly contexts: ComplianceContextService,
    private readonly vendors: VendorRepository,
    private readonly scores: ScoresRepository,
    private readonly keyLabels: KeyLabelsRepository,
    private readonly radar: RadarService,
    private readonly audit: AuditService,
    @InjectPinoLogger(AssessmentService.name) private readonly logger: LogSink,
  ) {}

  async assess(
    organizationId: string,
    noticeId: string,
    locale: Locale,
    body: AssessBody,
  ): Promise<Assessment> {
    const context = await this.contexts.load(noticeId, organizationId);
    return this.evaluate(context, locale, body);
  }

  /**
   * Stores the vendor's own answers and returns the assessment recomputed with
   * them, in one round trip. Ids must be requirements this organization is
   * shown for this notice: an answer can never reach another tender's row, a
   * withheld row, or another organization's private row. An answer is filed
   * under the row's criterion, so a later re-read of the tender keeps it; it
   * settles only what the profile leaves open, and a contradiction is shown.
   */
  async declare(
    principal: Principal,
    organizationId: string,
    noticeId: string,
    locale: Locale,
    body: DeclarationsBody,
    client: ClientInfo,
  ): Promise<Assessment> {
    const context = await this.contexts.load(noticeId, organizationId);
    const visible = new Map(context.visible.rows.map((row) => [row.id, row.criterionId]));
    const unknown = body.declarations.flatMap((entry, index) =>
      visible.has(entry.requirementId)
        ? []
        : [{ path: `declarations.${index}.requirementId`, code: 'not_found' }],
    );
    if (unknown.length > 0) {
      throw new AppError(
        'invalid',
        400,
        'Some answers name requirements this tender does not show.',
        {
          fields: unknown,
        },
      );
    }
    const changes = body.declarations.map((entry) => ({
      ...entry,
      criterionId: visible.get(entry.requirementId) ?? entry.requirementId,
    }));
    await this.vendors.transaction(async (tx) => {
      await this.vendors.saveDeclarations(organizationId, noticeId, principal.userId, changes, tx);
      await this.audit.record(
        {
          action: 'compliance.declarations_update',
          targetType: 'notice',
          targetId: noticeId,
          actorUserId: principal.userId,
          organizationId,
          // Ids and counts only: the answers are the vendor's own business claims.
          metadata: {
            requirementIds: body.declarations.map((entry) => entry.requirementId),
            answered: body.declarations.filter((entry) => entry.answer !== null).length,
            withdrawn: body.declarations.filter((entry) => entry.answer === null).length,
          },
          client,
        },
        tx,
      );
    });
    const declarations = await this.contexts.reloadDeclarations(context);
    return this.evaluate({ ...context, declarations }, locale, {
      jointVenture: body.jointVenture,
    });
  }

  private async evaluate(
    context: ComplianceContext,
    locale: Locale,
    body: AssessBody,
  ): Promise<Assessment> {
    const choice = chooseBid(context.vendor, body);
    const assessedAt = new Date();
    const run = runAssessment(
      evaluables(context.visible.rows, locale, context.similar),
      choice.bid,
      declarationMap(context.declarations, context.visible.rows),
      context.fx,
      bidderContext(context.notice, context.vendor),
      m3Rules(context.notice.publishedOn, assessedAt, context.notice.source),
    );
    if (choice.isStoredProfile) {
      await this.cacheScore(context, complianceScoreRow(run.final, assessedAt));
    }
    const [keyLabels, radar] = await Promise.all([
      this.keyLabels.labels(context.visible.rows.flatMap((row) => subjectKeys(row.expression))),
      this.readRadar(context.notice.id),
    ]);
    return toAssessmentView({
      noticeId: context.notice.id,
      organizationId: context.vendor.organizationId,
      locale,
      keyLabels,
      run,
      bid: choice.bid,
      excluded: context.visible.excluded,
      declarations: context.declarations,
      profileName: context.vendor.name,
      decision: decisionFor(
        run,
        choice.bid,
        context.notice,
        context.vendor.kind,
        assessedAt,
        context.vendor.screening,
        radar,
      ),
      profileUpdatedAt: choice.isStoredProfile ? context.vendor.profileUpdatedAt : null,
      assessedAt,
    });
  }

  /**
   * The notice's radar under the current rules, as its page shows it (an older
   * row reads `pending`). A failed read costs the radar's say in the card — which
   * then says the radar was not read — never the assessment.
   */
  private async readRadar(noticeId: string): Promise<DecisionRadar | null> {
    try {
      return decisionRadar(await this.radar.forNotice(noticeId));
    } catch (error) {
      this.logger.warn(
        { err: ensureError(error), noticeId },
        'radar not read for the decision card',
      );
      return null;
    }
  }

  /** The verdict is already computed; losing the list cache must not turn it into a 500. */
  private async cacheScore(
    context: ComplianceContext,
    row: ReturnType<typeof complianceScoreRow>,
  ): Promise<void> {
    try {
      await this.scores.saveCompliance(context.vendor.organizationId, context.notice.id, row);
    } catch (error) {
      this.logger.warn(
        {
          err: ensureError(error),
          organizationId: context.vendor.organizationId,
          noticeId: context.notice.id,
        },
        'compliance score cache not written',
      );
    }
  }
}
