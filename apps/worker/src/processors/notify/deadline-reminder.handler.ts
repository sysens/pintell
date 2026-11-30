import type { JsonObject } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import {
  complianceScores,
  isClosedByIssuer,
  isOpportunityNotice,
  notices,
  notifications,
  organizationMembers,
  organizations,
  users,
} from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, inArray, isNull, lte, sql } from 'drizzle-orm';

import { Clock } from '../../infra/clock.js';
import { DATABASE } from '../../infra/tokens.js';
import type { JobResult } from '../../runtime/handler.js';
import { notificationRow } from '../shared/notifications.js';

/** How far ahead a closing deadline is announced: three daily runs see it before it closes. */
export const REMINDER_WINDOW_HOURS = 72;
const HOUR_MS = 3_600_000;
const REMINDER_TYPE = 'deadline_reminder';

export interface DueReminder {
  readonly organizationId: string;
  readonly noticeId: string;
  readonly title: string | null;
  readonly deadlineAt: Date;
}

export interface ReminderRow {
  readonly userId: string;
  readonly organizationId: string;
  readonly type: string;
  readonly payload: JsonObject;
}

export abstract class ReminderStore {
  /** (organization, tender) pairs assessed, closing in (now, until], not reminded yet. */
  abstract due(now: Date, until: Date): Promise<DueReminder[]>;
  abstract members(
    organizationIds: readonly string[],
  ): Promise<{ organizationId: string; userId: string }[]>;
  abstract insert(rows: readonly ReminderRow[]): Promise<void>;
}

@Injectable()
export class DrizzleReminderStore extends ReminderStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async due(now: Date, until: Date): Promise<DueReminder[]> {
    const rows = await this.db
      .select({
        organizationId: complianceScores.organizationId,
        noticeId: notices.id,
        title: notices.title,
        deadlineAt: notices.deadlineAt,
      })
      .from(complianceScores)
      .innerJoin(notices, eq(notices.id, complianceScores.noticeId))
      .innerJoin(organizations, eq(organizations.id, complianceScores.organizationId))
      .where(
        and(
          isOpportunityNotice(),
          sql`not ${isClosedByIssuer()}`,
          gt(notices.deadlineAt, now),
          lte(notices.deadlineAt, until),
          eq(organizations.status, 'confirmed'),
          isNull(organizations.deletedAt),
          // Once per tender per organization, whichever day first saw it close.
          sql`not exists (select 1 from ${notifications} where ${notifications.organizationId} = ${complianceScores.organizationId} and ${notifications.type} = ${REMINDER_TYPE} and ${notifications.payload}->>'noticeId' = ${notices.id})`,
        ),
      );
    return rows.flatMap((row) =>
      row.deadlineAt === null ? [] : [{ ...row, deadlineAt: row.deadlineAt }],
    );
  }

  members(
    organizationIds: readonly string[],
  ): Promise<{ organizationId: string; userId: string }[]> {
    if (organizationIds.length === 0) {
      return Promise.resolve([]);
    }
    return this.db
      .select({
        organizationId: organizationMembers.organizationId,
        userId: organizationMembers.userId,
      })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(
        and(
          inArray(organizationMembers.organizationId, [...organizationIds]),
          isNull(users.deletedAt),
        ),
      );
  }

  async insert(rows: readonly ReminderRow[]): Promise<void> {
    if (rows.length > 0) {
      await this.db.insert(notifications).values([...rows]);
    }
  }
}

/** Pure: one notification per member of each organization, per tender closing soon. */
export function reminderRows(
  due: readonly DueReminder[],
  members: readonly { readonly organizationId: string; readonly userId: string }[],
  now: Date,
): ReminderRow[] {
  const byOrganization = new Map<string, string[]>();
  for (const member of members) {
    byOrganization.set(member.organizationId, [
      ...(byOrganization.get(member.organizationId) ?? []),
      member.userId,
    ]);
  }
  return due.flatMap((reminder) => {
    const row = notificationRow(
      'deadline_reminder',
      {
        noticeId: reminder.noticeId,
        title: reminder.title ?? reminder.noticeId,
        deadlineAt: reminder.deadlineAt.toISOString(),
      },
      now,
    );
    return (byOrganization.get(reminder.organizationId) ?? []).map((userId) => ({
      userId,
      organizationId: reminder.organizationId,
      type: row.type,
      payload: row.payload,
    }));
  });
}

/**
 * Deadline reminders (L-63): every organization that assessed a tender
 * (it has a compliance score) is told once, when the tender's resolved
 * deadline comes within 72 hours. The tender's `deadline_at` is the instant
 * compared, never the calendar date.
 */
@Injectable()
export class DeadlineReminderHandler {
  constructor(
    private readonly store: ReminderStore,
    private readonly clock: Clock,
  ) {}

  /** The payload is empty: the window is the worker's to compute. */
  async handle(): Promise<JobResult> {
    const now = this.clock.now();
    const due = await this.store.due(
      now,
      new Date(now.getTime() + REMINDER_WINDOW_HOURS * HOUR_MS),
    );
    const members = await this.store.members([
      ...new Set(due.map((entry) => entry.organizationId)),
    ]);
    const rows = reminderRows(due, members, now);
    await this.store.insert(rows);
    return {
      tenders: new Set(due.map((entry) => entry.noticeId)).size,
      organizations: new Set(due.map((entry) => entry.organizationId)).size,
      notifications: rows.length,
    };
  }
}
