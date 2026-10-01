import type { OrganizationKind, OrganizationStatus } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { organizationMembers, organizations, users } from '@pintell/db/schema';
import type { JobPayload } from '@pintell/jobs';
import {
  formatNewOrganizationMessage,
  type NewOrganizationNotice,
  TelegramNotifier,
} from '@pintell/server-kit';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';

import type { WorkerSettings } from '../../config/env.js';
import { DATABASE, WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';

export interface OrganizationForReview {
  readonly id: string;
  readonly name: string;
  readonly kind: OrganizationKind | null;
  readonly status: OrganizationStatus;
  readonly createdAt: Date;
  readonly registrant: {
    readonly fullName: string | null;
    readonly email: string | null;
    readonly phone: string | null;
  } | null;
}

export abstract class OrganizationStore {
  abstract forReview(organizationId: string): Promise<OrganizationForReview | null>;
}

@Injectable()
export class DrizzleOrganizationStore extends OrganizationStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async forReview(organizationId: string): Promise<OrganizationForReview | null> {
    const [organization] = await this.db
      .select({
        id: organizations.id,
        name: organizations.name,
        kind: organizations.kind,
        status: organizations.status,
        createdAt: organizations.createdAt,
      })
      .from(organizations)
      .where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt)));
    if (organization === undefined) {
      return null;
    }
    // The registrant: the first admin (Clerk makes the creator an admin), else the first member.
    const [registrant] = await this.db
      .select({ fullName: users.fullName, email: users.email, phone: users.phone })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(eq(organizationMembers.organizationId, organizationId))
      .orderBy(
        sql`case when ${organizationMembers.role} = 'admin' then 0 else 1 end`,
        organizationMembers.createdAt,
      )
      .limit(1);
    return { ...organization, registrant: registrant ?? null };
  }
}

/** Operators read Telegram in English; the kind label is written for them, not translated. */
const KIND_LABELS: Readonly<Record<OrganizationKind, string>> = {
  firm: 'Firm',
  contractor: 'Contractor',
  individual: 'Individual',
};

/** The console page an operator confirms or rejects from; null without CONSOLE_URL. */
export function consoleLink(consoleUrl: string | null, organizationId: string): string | null {
  return consoleUrl === null
    ? null
    : `${consoleUrl.replace(/\/+$/, '')}/organizations/${encodeURIComponent(organizationId)}`;
}

/** Pure: the notice the formatter renders. */
export function reviewNotice(
  organization: OrganizationForReview,
  consoleUrl: string | null,
): NewOrganizationNotice {
  const registrant = organization.registrant;
  const email = registrant?.email ?? null;
  const phone = registrant?.phone ?? null;
  const link = consoleLink(consoleUrl, organization.id);
  return {
    organizationName: organization.name,
    ...(organization.kind === null ? {} : { organizationKind: KIND_LABELS[organization.kind] }),
    createdBy: {
      name: registrant?.fullName ?? email ?? 'unknown',
      ...(email === null ? {} : { email }),
      ...(phone === null ? {} : { phone }),
    },
    createdAt: organization.createdAt,
    ...(link === null ? {} : { consoleUrl: link }),
  };
}

/**
 * Tells the operators a new organization waits for review (L-42): they read
 * Telegram all day and their inbox once. A deployment without Telegram logs
 * the skip and succeeds; a Telegram outage throws, so BullMQ retries it on
 * the notify backoff (a late notice is still useful). An organization already
 * reviewed by the time the job runs is not announced.
 */
@Injectable()
export class OperatorNewOrganizationHandler {
  constructor(
    private readonly store: OrganizationStore,
    private readonly telegram: TelegramNotifier,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(
    payload: JobPayload<'operator-new-organization'>,
    context: JobContext,
  ): Promise<JobResult> {
    const organization = await this.store.forReview(payload.organizationId);
    if (organization === null) {
      return { sent: false, reason: 'missing' };
    }
    if (organization.status !== 'pending') {
      return { sent: false, reason: 'already_reviewed', status: organization.status };
    }
    if (!this.telegram.configured) {
      context.log.info(
        { organizationId: organization.id },
        'Telegram not configured; operator notice skipped',
      );
      return { sent: false, reason: 'not_configured' };
    }
    const message = formatNewOrganizationMessage(
      reviewNotice(organization, this.settings.consoleUrl),
    );
    const result = await this.telegram.sendMessage(message);
    return result.sent ? { sent: true } : { sent: false, reason: result.reason };
  }
}
