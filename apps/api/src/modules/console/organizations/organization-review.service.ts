import { Inject, Injectable } from '@nestjs/common';
import type { Authz } from '@pintell/authz';
import {
  type BulkOrganizationReviewBody,
  type BulkOrganizationReviewResponse,
  type ConsoleOrganizationDetail,
  ensureError,
  type JsonObject,
  type UpdateConsoleOrganizationBody,
} from '@pintell/contracts';
import { usagePeriod } from '@pintell/db';
import type { Analytics } from '@pintell/server-kit';

import { AppError, notFound } from '../../../common/errors/app-error.js';
import { InjectAnalytics } from '../../../infrastructure/analytics/analytics.module.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { InjectAuthz } from '../../../infrastructure/authz/authz.tokens.js';
import { PermissionsService } from '../../../infrastructure/authz/permissions.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import {
  type OrganizationChange,
  type OrganizationRow,
  OrganizationsRepository,
} from './organizations.repository.js';
import { OrganizationsService } from './organizations.service.js';

export type OrganizationStore = Pick<
  OrganizationsRepository,
  'transaction' | 'find' | 'update' | 'notifyMembers'
>;
export type OrganizationReader = Pick<OrganizationsService, 'detail'>;
export type AuditWriter = Pick<AuditService, 'record'>;
export type AttributeWriter = Pick<Authz, 'writeAttributes'>;
export type DecisionCache = Pick<PermissionsService, 'clearDecisions'>;

export interface OrganizationUpdatePlan {
  readonly change: OrganizationChange;
  /** Set when the review status actually changes; drives notifications and the verb. */
  readonly decision: 'confirmed' | 'rejected' | null;
  readonly action: string;
  /** Before/after of every field this request changes (the audit row's facts). */
  readonly changes: JsonObject;
}

/**
 * What a PATCH changes, field by field. A repeated request plans no change,
 * which is what makes a retry after a Permify failure safe: nothing is written
 * or notified twice, and the attribute write is simply repeated.
 */
export function planOrganizationUpdate(
  before: Pick<OrganizationRow, 'status' | 'plan' | 'tokenLimitOverride' | 'reviewNote'>,
  body: UpdateConsoleOrganizationBody,
  actorUserId: string,
  now: Date,
): OrganizationUpdatePlan {
  const change: {
    -readonly [Key in keyof OrganizationChange]: OrganizationChange[Key];
  } = {};
  const changes: Record<string, { before: string | number | null; after: string | number | null }> =
    {};
  let decision: OrganizationUpdatePlan['decision'] = null;
  if (body.status !== undefined && body.status !== before.status) {
    decision = body.status;
    change.status = body.status;
    change.reviewedByUserId = actorUserId;
    change.reviewedAt = now;
    change.reviewNote = body.note ?? null;
    changes.status = { before: before.status, after: body.status };
  } else if (body.note !== undefined && body.note !== before.reviewNote) {
    change.reviewNote = body.note;
  }
  if (change.reviewNote !== undefined && change.reviewNote !== before.reviewNote) {
    changes.reviewNote = { before: before.reviewNote, after: change.reviewNote };
  }
  if (body.plan !== undefined && body.plan !== before.plan) {
    change.plan = body.plan;
    changes.plan = { before: before.plan, after: body.plan };
  }
  if (
    body.tokenLimitOverride !== undefined &&
    body.tokenLimitOverride !== before.tokenLimitOverride
  ) {
    change.tokenLimitOverride = body.tokenLimitOverride;
    changes.tokenLimitOverride = {
      before: before.tokenLimitOverride,
      after: body.tokenLimitOverride,
    };
  }
  let action = 'organization.update';
  if (decision === 'confirmed') {
    action = 'organization.confirm';
  } else if (decision === 'rejected') {
    action = 'organization.reject';
  }
  return { change, decision, action, changes };
}

/**
 * `PATCH /v1/console/organizations/:id` (L-42, L-51): review decision, plan
 * and per-organization token override.
 *
 * Consistency with Permify: the row, the members' notifications and the audit
 * entry commit together first; then `organization:<id>$confirmed` is written.
 * If Permify fails the response is 503 and the stored decision stands — the
 * same request again finds nothing left to change in the database and only
 * repeats the attribute write, which is idempotent.
 */
@Injectable()
export class OrganizationReviewService {
  constructor(
    @Inject(OrganizationsRepository) private readonly organizations: OrganizationStore,
    @Inject(OrganizationsService) private readonly reader: OrganizationReader,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @InjectAuthz() private readonly authz: AttributeWriter,
    @Inject(PermissionsService) private readonly permissions: DecisionCache,
    @InjectAnalytics() private readonly analytics: Pick<Analytics, 'capture'>,
  ) {}

  async update(
    id: string,
    body: UpdateConsoleOrganizationBody,
    actor: ConsoleActor,
    now: Date = new Date(),
  ): Promise<ConsoleOrganizationDetail> {
    const before = await this.organizations.find(id, usagePeriod(now));
    if (before === null) {
      throw notFound('The organization does not exist.');
    }
    await this.apply(id, before, body, actor, now);
    return this.reader.detail(id, now);
  }

  /**
   * `POST /v1/console/organizations/review`: the same decision for each
   * organization, one at a time and exactly as a PATCH would make it. An
   * organization already in that state keeps its note and review stamp (only
   * its Permify attribute is written again); a Permify outage marks that one
   * `failed` and the rest still go ahead — sending the request again finishes it.
   */
  async reviewMany(
    body: BulkOrganizationReviewBody,
    actor: ConsoleActor,
    now: Date = new Date(),
  ): Promise<BulkOrganizationReviewResponse> {
    const period = usagePeriod(now);
    const results: BulkOrganizationReviewResponse['results'] = [];
    for (const id of body.ids) {
      const before = await this.organizations.find(id, period);
      if (before === null) {
        results.push({ id, outcome: 'not_found' });
        continue;
      }
      const decision: UpdateConsoleOrganizationBody =
        before.status === body.status || body.note === undefined
          ? { status: body.status }
          : { status: body.status, note: body.note };
      try {
        const plan = await this.apply(id, before, decision, actor, now);
        results.push({ id, outcome: plan.decision === null ? 'unchanged' : 'updated' });
      } catch (error) {
        if (!(error instanceof AppError) || error.code !== 'service_unavailable') {
          throw error;
        }
        results.push({ id, outcome: 'failed' });
      }
    }
    return { results };
  }

  private async apply(
    id: string,
    before: OrganizationRow,
    body: UpdateConsoleOrganizationBody,
    actor: ConsoleActor,
    now: Date,
  ): Promise<OrganizationUpdatePlan> {
    const plan = planOrganizationUpdate(before, body, actor.userId, now);
    if (Object.keys(plan.changes).length > 0) {
      await this.organizations.transaction(async (tx) => {
        await this.organizations.update(id, plan.change, tx);
        if (plan.decision !== null) {
          await this.organizations.notifyMembers(
            id,
            {
              type: `organization_${plan.decision}`,
              payload: {
                organizationId: id,
                organizationName: before.name,
                note: body.note ?? null,
              },
            },
            tx,
          );
        }
        await this.audit.record(
          auditEntry(actor, {
            action: plan.action,
            targetType: 'organization',
            targetId: id,
            organizationId: id,
            metadata: { changes: plan.changes },
          }),
          tx,
        );
      });
    }
    if (body.status !== undefined) {
      await this.writeConfirmation(id, body.status === 'confirmed');
    }
    if (plan.decision !== null) {
      this.analytics.capture({
        distinctId: actor.userId,
        event: `organization_${plan.decision}`,
        organizationId: id,
      });
    }
    return plan;
  }

  private async writeConfirmation(id: string, confirmed: boolean): Promise<void> {
    try {
      await this.authz.writeAttributes([
        { entity: { type: 'organization', id }, attribute: 'confirmed', value: confirmed },
      ]);
    } catch (error) {
      throw new AppError(
        'service_unavailable',
        503,
        'The decision is saved, but product access could not be updated yet. Send the same request again to finish.',
        { cause: ensureError(error), retryAfterSeconds: 5 },
      );
    }
    this.permissions.clearDecisions();
  }
}
