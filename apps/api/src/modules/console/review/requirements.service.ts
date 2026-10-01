import { Inject, Injectable } from '@nestjs/common';
import type {
  ConsoleRequirement,
  ConsoleRequirementListQuery,
  ConsoleRequirementListResponse,
  RequirementNoticeListQuery,
  RequirementNoticeListResponse,
  ReviewRequirementBody,
} from '@pintell/contracts';
import { InjectPinoLogger } from 'nestjs-pino';

import { AppError, notFound } from '../../../common/errors/app-error.js';
import { buildPage } from '../../../common/http/pagination.js';
import type { LogSink } from '../../../common/logging/log-sink.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { CacheService } from '../../../infrastructure/cache/cache.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { isUuid } from '../shared/ids.js';
import { type RequirementRow, toConsoleRequirement } from './requirement-rows.js';
import { RequirementsRepository } from './requirements.repository.js';

export type RequirementStore = Pick<
  RequirementsRepository,
  'transaction' | 'list' | 'find' | 'review' | 'notices'
>;
export type AuditWriter = Pick<AuditService, 'record'>;
export type CacheInvalidator = Pick<CacheService, 'invalidateTags'>;

/** Whether a decision changes anything: repeating the same review is a no-op. */
export function reviewChanges(
  row: Pick<RequirementRow, 'reviewStatus' | 'reviewNote'>,
  body: ReviewRequirementBody,
): boolean {
  return row.reviewStatus !== body.decision || row.reviewNote !== (body.note ?? null);
}

/**
 * The requirement audit list and review decisions (L-47, L-31). A rejected
 * row never reaches a vendor; the tender caches are invalidated after every
 * decision so the product stops (or starts) showing it at once.
 */
@Injectable()
export class RequirementsService {
  constructor(
    @Inject(RequirementsRepository) private readonly requirements: RequirementStore,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @Inject(CacheService) private readonly cache: CacheInvalidator,
    @InjectPinoLogger(RequirementsService.name) private readonly logger: LogSink,
  ) {}

  async list(query: ConsoleRequirementListQuery): Promise<ConsoleRequirementListResponse> {
    if (query.documentId !== undefined && !isUuid(query.documentId)) {
      return buildPage([], query, { total: 0, isEstimate: false });
    }
    const { rows, total } = await this.requirements.list(query);
    return buildPage(this.describeAll(rows), query, { total, isEstimate: false });
  }

  async notices(query: RequirementNoticeListQuery): Promise<RequirementNoticeListResponse> {
    return { items: await this.requirements.notices(query.q, query.limit) };
  }

  async review(
    id: string,
    body: ReviewRequirementBody,
    actor: ConsoleActor,
    now: Date = new Date(),
  ): Promise<ConsoleRequirement> {
    const before = await this.requirements.find(id);
    if (before === null) {
      throw notFound('The requirement does not exist.');
    }
    if (reviewChanges(before, body)) {
      await this.requirements.transaction(async (tx) => {
        await this.requirements.review(
          id,
          { decision: body.decision, note: body.note ?? null, reviewerId: actor.userId, at: now },
          tx,
        );
        await this.audit.record(
          auditEntry(actor, {
            action: 'requirement.review',
            targetType: 'requirement',
            targetId: id,
            organizationId: before.ownerOrganizationId,
            metadata: {
              noticeId: before.noticeId,
              key: before.key,
              reviewStatus: { before: before.reviewStatus, after: body.decision },
              note: body.note ?? null,
            },
          }),
          tx,
        );
      });
    }
    // Also on a repeat: a first attempt may have committed and then failed here.
    await this.cache.invalidateTags(['tenders']);
    const after = await this.requirements.find(id);
    const requirement = after === null ? null : toConsoleRequirement(after);
    if (requirement === null) {
      throw new AppError('conflict', 409, 'The requirement changed while it was reviewed.');
    }
    return requirement;
  }

  private describeAll(rows: readonly RequirementRow[]): ConsoleRequirement[] {
    return rows.flatMap((row) => {
      const requirement = toConsoleRequirement(row);
      if (requirement === null) {
        this.logger.warn({ requirementId: row.id }, 'stored requirement expression is invalid');
        return [];
      }
      return [requirement];
    });
  }
}
